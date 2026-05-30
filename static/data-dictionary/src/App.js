// import React, { useEffect, useState } from 'react';
// import { invoke } from '@forge/bridge';

// function App() {
//   const [data, setData] = useState(null);

//   useEffect(() => {
//     invoke('getText', { example: 'my-invoke-variable' }).then(setData);
//   }, []);

//   return <div>{data ? data : 'Loading...'}</div>;
// }

// export default App;



import React, { useState, useRef, useEffect } from "react";
import { invoke } from "@forge/bridge";

var initialData = [
  { id: 1, name: "Ada Lovelace", email: "ada@babbage.io", role: "Engineer", age: 36, status: "Active" },
  { id: 2, name: "Grace Hopper", email: "grace@navy.mil", role: "Admiral", age: 85, status: "Inactive" },
  { id: 3, name: "Alan Turing", email: "alan@bletchley.uk", role: "Cryptanalyst", age: 41, status: "Active" },
  { id: 4, name: "Linus Torvalds", email: "linus@kernel.org", role: "Engineer", age: 54, status: "Active" },
];

var COLUMNS = [
  { key: "name", label: "Name", type: "text", required: true, minLen: 2 },
  { key: "email", label: "Email", type: "email", required: true },
  { key: "role", label: "Role", type: "text", required: true },
  { key: "age", label: "Age", type: "number", required: true, min: 1, max: 120 },
  { key: "status", label: "Status", type: "select", options: ["Active", "Inactive", "Pending"], required: true },
];

function validate(key, value, col, rowStatus) {
  if (col.required && String(value).trim() === "") return "Required";
  if (col.type === "email") {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "Invalid email";
  }
  if (col.type === "number") {
    var n = Number(value);
    if (isNaN(n)) return "Must be a number";
    if (key === "age" && rowStatus === "Active") {
      if (String(value).trim() === "") return "Required when Active";
      if (n < 35 || n > 45) return "Must be 35\u201345 when Active";
    } else {
      if (col.min !== undefined && n < col.min) return "Min " + col.min;
      if (col.max !== undefined && n > col.max) return "Max " + col.max;
    }
  }
  if (col.type === "text" && col.minLen && String(value).trim().length < col.minLen)
    return "Min " + col.minLen + " chars";
  return null;
}

function validateRow(row) {
  var errors = {};
  for (var i = 0; i < COLUMNS.length; i++) {
    var col = COLUMNS[i];
    var err = validate(col.key, row[col.key] != null ? row[col.key] : "", col, row.status);
    if (err) errors[col.key] = err;
  }
  return errors;
}

function emptyRow() {
  return { id: Date.now(), name: "", email: "", role: "", age: "", status: "Active" };
}

export default function App() {
  var [rows, setRows] = useState(initialData);
  var [editing, setEditing] = useState(null);
  var [editValues, setEditValues] = useState({});
  var [rowErrors, setRowErrors] = useState({});
  var [addingRow, setAddingRow] = useState(null);
  var [newRowErrors, setNewRowErrors] = useState({});
  var [saved, setSaved] = useState(null);
  var [loading, setLoading] = useState(true);
  var [saving, setSaving] = useState(false);
  var inputRef = useRef(null);

  // Load rows from Forge KV on mount
  useEffect(function () {
    invoke("getRows")
      .then(function (data) {
        if (data && Array.isArray(data) && data.length > 0) {
          setRows(data);
        }
      })
      .catch(function (err) {
        console.error("Failed to load rows from KV storage:", err);
      })
      .finally(function () {
        setLoading(false);
      });
  }, []);

  // Persist rows to Forge KV whenever rows change (skip initial load)
  var isFirstRender = useRef(true);
  useEffect(function () {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    setSaving(true);
    invoke("saveRows", { rows: rows })
      .catch(function (err) {
        console.error("Failed to save rows to KV storage:", err);
      })
      .finally(function () {
        setSaving(false);
      });
  }, [rows]);

  useEffect(function () {
    if (inputRef.current) inputRef.current.focus();
  }, [editing, addingRow]);

  function startEdit(rowId, key) {
    var row = rows.find(function (r) { return r.id === rowId; });
    setEditing({ rowId: rowId, key: key });
    var newVals = Object.assign({}, editValues);
    newVals[rowId + "_" + key] = row[key];
    setEditValues(newVals);
  }

  function commitEdit(rowId, key) {
    var col = COLUMNS.find(function (c) { return c.key === key; });
    var cellKey = rowId + "_" + key;
    var val = editValues[cellKey] != null ? editValues[cellKey] : "";
    var row = rows.find(function (r) { return r.id === rowId; });
    var pendingStatus = key === "status" ? val : (editValues[rowId + "_status"] != null ? editValues[rowId + "_status"] : row.status);
    var err = validate(key, val, col, pendingStatus);
    if (err) {
      setRowErrors(function (prev) {
        var next = Object.assign({}, prev);
        next[cellKey] = err;
        return next;
      });
      return;
    }
    setRowErrors(function (prev) {
      var next = Object.assign({}, prev);
      delete next[cellKey];
      return next;
    });
    var newVal = col.type === "number" ? Number(val) : val;
    var updatedRow = Object.assign({}, row, { [key]: newVal });
    setRows(function (prev) {
      return prev.map(function (r) { return r.id === rowId ? updatedRow : r; });
    });
    if (key === "status") {
      var agecol = COLUMNS.find(function (c) { return c.key === "age"; });
      var ageErr = validate("age", updatedRow.age, agecol, updatedRow.status);
      if (ageErr) {
        setRowErrors(function (prev) {
          var next = Object.assign({}, prev);
          next[rowId + "_age"] = ageErr;
          return next;
        });
      } else {
        setRowErrors(function (prev) {
          var next = Object.assign({}, prev);
          delete next[rowId + "_age"];
          return next;
        });
      }
    }
    setEditing(null);
    flash(rowId);
  }

  function flash(id) {
    setSaved(id);
    setTimeout(function () { setSaved(null); }, 900);
  }

  function deleteRow(id) {
    setRows(function (prev) { return prev.filter(function (r) { return r.id !== id; }); });
  }

  function startAddRow() {
    setAddingRow(emptyRow());
    setNewRowErrors({});
  }

  function commitAddRow() {
    var errors = validateRow(addingRow);
    if (Object.keys(errors).length > 0) {
      setNewRowErrors(errors);
      return;
    }
    setRows(function (prev) { return prev.concat([addingRow]); });
    setAddingRow(null);
    setNewRowErrors({});
  }

  function handleKeyDown(e, rowId, key) {
    if (e.key === "Enter") commitEdit(rowId, key);
    if (e.key === "Escape") setEditing(null);
  }

  function handleNewKeyDown(e, key) {
    if (e.key === "Tab" && key === COLUMNS[COLUMNS.length - 1].key) {
      e.preventDefault();
      commitAddRow();
    }
    if (e.key === "Escape") setAddingRow(null);
  }

  if (loading) {
    return React.createElement(
      "div",
      { style: styles.loadingWrap },
      React.createElement("span", { style: styles.loadingText }, "Loading…")
    );
  }

  return React.createElement(
    "div",
    { style: styles.page },
    React.createElement("style", null, css),
    React.createElement(
      "div",
      { style: styles.card },

      // Header
      React.createElement(
        "div",
        { style: styles.header },
        React.createElement(
          "div",
          null,
          React.createElement("div", { style: styles.label }, "DATA GRID"),
          React.createElement("h1", { style: styles.title }, "Team Registry")
        ),
        React.createElement(
          "div",
          { style: { display: "flex", alignItems: "center", gap: 10 } },
          saving && React.createElement("span", { style: styles.savingBadge }, "Saving…"),
          React.createElement(
            "button",
            { style: styles.addBtn, onClick: startAddRow, disabled: !!addingRow, className: "add-btn" },
            React.createElement("span", { style: { fontSize: 18, lineHeight: 1 } }, "+"),
            " Add Row"
          )
        )
      ),

      // Rule note
      React.createElement(
        "div",
        { style: styles.ruleNote },
        React.createElement("span", { style: styles.ruleIcon }, "\u26A1"),
        React.createElement(
          "span",
          null,
          "Rule: when status is ",
          React.createElement("strong", null, "Active"),
          ", age must be between ",
          React.createElement("strong", null, "35\u201345")
        )
      ),

      // Table
      React.createElement(
        "div",
        { style: styles.tableWrap },
        React.createElement(
          "table",
          { style: styles.table },
          React.createElement(
            "thead",
            null,
            React.createElement(
              "tr",
              null,
              COLUMNS.map(function (col) {
                return React.createElement("th", { key: col.key, style: styles.th }, col.label);
              }),
              React.createElement("th", { style: Object.assign({}, styles.th, { width: 48 }) })
            )
          ),
          React.createElement(
            "tbody",
            null,
            rows.map(function (row) {
              return React.createElement(
                "tr",
                {
                  key: row.id,
                  style: Object.assign({}, styles.tr, {
                    background: saved === row.id ? "rgba(34,197,94,0.07)" : undefined,
                    transition: "background 0.4s",
                  }),
                  className: "data-row",
                },
                COLUMNS.map(function (col) {
                  var cellKey = row.id + "_" + col.key;
                  var isEditing = editing && editing.rowId === row.id && editing.key === col.key;
                  var err = rowErrors[cellKey];
                  return React.createElement(
                    "td",
                    {
                      key: col.key,
                      style: styles.td,
                      onClick: function () { if (!isEditing) startEdit(row.id, col.key); },
                      className: "editable-cell",
                    },
                    isEditing
                      ? React.createElement(
                          "div",
                          { style: styles.editWrap },
                          col.type === "select"
                            ? React.createElement(
                                "select",
                                {
                                  ref: inputRef,
                                  value: editValues[cellKey] != null ? editValues[cellKey] : row[col.key],
                                  onChange: function (e) {
                                    var nv = Object.assign({}, editValues);
                                    nv[cellKey] = e.target.value;
                                    setEditValues(nv);
                                  },
                                  onBlur: function () { commitEdit(row.id, col.key); },
                                  onKeyDown: function (e) { handleKeyDown(e, row.id, col.key); },
                                  style: styles.select,
                                },
                                col.options.map(function (o) {
                                  return React.createElement("option", { key: o }, o);
                                })
                              )
                            : React.createElement("input", {
                                ref: inputRef,
                                type: col.type === "number" ? "number" : "text",
                                value: editValues[cellKey] != null ? editValues[cellKey] : row[col.key],
                                onChange: function (e) {
                                  var nv = Object.assign({}, editValues);
                                  nv[cellKey] = e.target.value;
                                  setEditValues(nv);
                                },
                                onBlur: function () { commitEdit(row.id, col.key); },
                                onKeyDown: function (e) { handleKeyDown(e, row.id, col.key); },
                                style: Object.assign({}, styles.input, { borderColor: err ? "#f87171" : "#6366f1" }),
                              }),
                          err && React.createElement("div", { style: styles.errTip }, err)
                        )
                      : React.createElement(
                          "div",
                          {
                            style: Object.assign({}, styles.cellContent, {
                              background: err ? "rgba(248,113,113,0.07)" : undefined,
                              borderRadius: 6,
                            }),
                          },
                          col.key === "status"
                            ? React.createElement(
                                "span",
                                {
                                  style: Object.assign({}, styles.badge, {
                                    background:
                                      row.status === "Active" ? "rgba(34,197,94,0.13)"
                                      : row.status === "Inactive" ? "rgba(239,68,68,0.11)"
                                      : "rgba(251,191,36,0.13)",
                                    color:
                                      row.status === "Active" ? "#16a34a"
                                      : row.status === "Inactive" ? "#dc2626"
                                      : "#b45309",
                                  }),
                                },
                                row[col.key]
                              )
                            : React.createElement(
                                "span",
                                {
                                  style: col.key === "name"
                                    ? styles.nameCell
                                    : Object.assign({}, styles.cellText, { color: err ? "#f87171" : undefined }),
                                },
                                row[col.key]
                              ),
                          err && !isEditing && React.createElement("span", { style: styles.errBadge, title: err }, "!"),
                          React.createElement("span", { style: styles.editIcon, className: "edit-icon" }, "\u270E")
                        )
                  );
                }),
                React.createElement(
                  "td",
                  { style: Object.assign({}, styles.td, { textAlign: "center" }) },
                  React.createElement(
                    "button",
                    {
                      style: styles.delBtn,
                      className: "del-btn",
                      onClick: function () { deleteRow(row.id); },
                      title: "Delete row",
                    },
                    "\xD7"
                  )
                )
              );
            }),

            // New row inline
            addingRow &&
              React.createElement(
                "tr",
                { style: Object.assign({}, styles.tr, { background: "rgba(99,102,241,0.04)" }) },
                COLUMNS.map(function (col, i) {
                  var err = newRowErrors[col.key];
                  return React.createElement(
                    "td",
                    { key: col.key, style: styles.td },
                    React.createElement(
                      "div",
                      { style: styles.editWrap },
                      col.type === "select"
                        ? React.createElement(
                            "select",
                            {
                              ref: i === 0 ? inputRef : null,
                              value: addingRow[col.key],
                              onChange: function (e) {
                                setAddingRow(Object.assign({}, addingRow, { [col.key]: e.target.value }));
                              },
                              onKeyDown: function (e) { handleNewKeyDown(e, col.key); },
                              style: styles.select,
                            },
                            col.options.map(function (o) {
                              return React.createElement("option", { key: o }, o);
                            })
                          )
                        : React.createElement("input", {
                            ref: i === 0 ? inputRef : null,
                            type: col.type === "number" ? "number" : "text",
                            placeholder: col.label,
                            value: addingRow[col.key],
                            onChange: function (e) {
                              setAddingRow(Object.assign({}, addingRow, { [col.key]: e.target.value }));
                            },
                            onKeyDown: function (e) { handleNewKeyDown(e, col.key); },
                            style: Object.assign({}, styles.input, { borderColor: err ? "#f87171" : "#6366f1" }),
                          }),
                      err && React.createElement("div", { style: styles.errTip }, err)
                    )
                  );
                }),
                React.createElement(
                  "td",
                  { style: Object.assign({}, styles.td, { textAlign: "center" }) },
                  React.createElement(
                    "button",
                    {
                      style: styles.delBtn,
                      className: "del-btn",
                      onClick: function () { setAddingRow(null); },
                      title: "Cancel",
                    },
                    "\xD7"
                  )
                )
              )
          )
        )
      ),

      // Add row footer buttons
      addingRow &&
        React.createElement(
          "div",
          { style: styles.addRowFooter },
          React.createElement(
            "button",
            { style: styles.cancelBtn, onClick: function () { setAddingRow(null); } },
            "Cancel"
          ),
          React.createElement(
            "button",
            { style: styles.saveBtn, onClick: commitAddRow, className: "save-btn" },
            "Save Row"
          )
        ),

      // Footer
      React.createElement(
        "div",
        { style: styles.footer },
        React.createElement(
          "span",
          { style: styles.footerText },
          rows.length + " record" + (rows.length !== 1 ? "s" : "") + " \xB7 Click any cell to edit \xB7 Enter to confirm \xB7 Esc to cancel"
        )
      )
    )
  );
}

var styles = {
  page: {
    minHeight: "100vh",
    background: "#0f0f13",
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "center",
    padding: "40px 16px",
    fontFamily: "'DM Mono', 'Fira Mono', 'Courier New', monospace",
  },
  card: {
    width: "100%",
    maxWidth: 860,
    background: "#17171f",
    borderRadius: 16,
    border: "1px solid #2a2a38",
    overflow: "hidden",
    boxShadow: "0 24px 80px rgba(0,0,0,0.5)",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "28px 32px 20px",
    borderBottom: "1px solid #2a2a38",
  },
  label: { fontSize: 10, letterSpacing: "0.2em", color: "#6366f1", fontWeight: 600, marginBottom: 4 },
  title: { margin: 0, fontSize: 22, fontWeight: 700, color: "#f1f1f3", letterSpacing: "-0.02em" },
  savingBadge: { fontSize: 11, color: "#6b6b80", letterSpacing: "0.05em" },
  ruleNote: {
    display: "flex", alignItems: "center", gap: 8,
    padding: "8px 32px",
    background: "rgba(99,102,241,0.06)",
    borderBottom: "1px solid #2a2a38",
    fontSize: 11, color: "#9898b0",
  },
  ruleIcon: { color: "#6366f1", fontSize: 13 },
  addBtn: {
    display: "flex", alignItems: "center", gap: 7,
    background: "#6366f1", color: "#fff", border: "none",
    borderRadius: 8, padding: "9px 18px", fontSize: 13,
    fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
    letterSpacing: "0.02em", transition: "background 0.15s",
  },
  tableWrap: { overflowX: "auto" },
  table: { width: "100%", borderCollapse: "collapse" },
  th: {
    textAlign: "left", padding: "10px 16px", fontSize: 10,
    letterSpacing: "0.15em", color: "#6b6b80", fontWeight: 600,
    textTransform: "uppercase", borderBottom: "1px solid #2a2a38",
    background: "#13131a",
  },
  tr: { borderBottom: "1px solid #1e1e28" },
  td: { padding: "4px 8px", verticalAlign: "middle", fontSize: 13, color: "#c8c8d4", cursor: "pointer", position: "relative" },
  cellContent: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 8px", borderRadius: 6, minHeight: 36, gap: 6 },
  cellText: { color: "#c8c8d4" },
  nameCell: { color: "#f1f1f3", fontWeight: 600 },
  errBadge: {
    display: "inline-flex", alignItems: "center", justifyContent: "center",
    width: 16, height: 16, borderRadius: "50%",
    background: "#dc2626", color: "#fff", fontSize: 10,
    fontWeight: 700, flexShrink: 0, cursor: "help",
  },
  editIcon: { fontSize: 11, color: "#3a3a50", opacity: 0, transition: "opacity 0.15s", flexShrink: 0 },
  badge: { display: "inline-block", padding: "2px 9px", borderRadius: 20, fontSize: 11, fontWeight: 600, letterSpacing: "0.05em" },
  editWrap: { position: "relative" },
  input: {
    width: "100%", background: "#0f0f17", border: "1.5px solid #6366f1",
    borderRadius: 6, padding: "7px 10px", fontSize: 13, color: "#f1f1f3",
    fontFamily: "inherit", outline: "none", boxSizing: "border-box", minWidth: 80,
  },
  select: {
    width: "100%", background: "#0f0f17", border: "1.5px solid #6366f1",
    borderRadius: 6, padding: "7px 10px", fontSize: 13, color: "#f1f1f3",
    fontFamily: "inherit", outline: "none", boxSizing: "border-box",
    cursor: "pointer", appearance: "none",
  },
  errTip: {
    position: "absolute", bottom: "calc(100% + 4px)", left: 0,
    background: "#dc2626", color: "#fff", fontSize: 10,
    padding: "3px 8px", borderRadius: 5, whiteSpace: "nowrap",
    fontWeight: 600, letterSpacing: "0.04em", zIndex: 10,
    boxShadow: "0 2px 8px rgba(0,0,0,0.4)",
  },
  delBtn: {
    background: "none", border: "none", color: "#3a3a50",
    fontSize: 18, lineHeight: 1, cursor: "pointer",
    padding: "4px 6px", borderRadius: 4, fontFamily: "inherit",
    transition: "color 0.15s, background 0.15s",
  },
  addRowFooter: {
    display: "flex", gap: 8, justifyContent: "flex-end",
    padding: "12px 32px", borderTop: "1px solid #2a2a38",
    background: "#13131a",
  },
  cancelBtn: {
    background: "none", border: "1px solid #2a2a38", color: "#6b6b80",
    borderRadius: 7, padding: "8px 18px", fontSize: 13,
    fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
  },
  saveBtn: {
    background: "#6366f1", border: "none", color: "#fff",
    borderRadius: 7, padding: "8px 20px", fontSize: 13,
    fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
  },
  footer: { padding: "12px 32px", borderTop: "1px solid #2a2a38", background: "#13131a" },
  footerText: { fontSize: 11, color: "#3a3a50", letterSpacing: "0.05em" },
  loadingWrap: { display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: "#0f0f13" },
  loadingText: { color: "#6b6b80", fontFamily: "'DM Mono', monospace", fontSize: 13 },
};

var css = [
  "@import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&display=swap');",
  ".data-row:hover { background: rgba(255,255,255,0.02) !important; }",
  ".data-row:hover .edit-icon { opacity: 1 !important; }",
  ".editable-cell:hover > div { background: rgba(99,102,241,0.07); }",
  ".del-btn:hover { color: #ef4444 !important; background: rgba(239,68,68,0.1) !important; }",
  ".add-btn:hover { background: #4f52d4 !important; }",
  ".save-btn:hover { background: #4f52d4 !important; }",
].join("\n");
