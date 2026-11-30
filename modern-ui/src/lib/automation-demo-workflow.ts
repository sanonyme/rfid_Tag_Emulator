/**
 * Bundled demo workflow used by the "Load demo" button in the Automation tab.
 * Showcases every node type across a few themed sequences. Generated — edit
 * examples/automation-node-showcase.json and re-run scripts/gen if you change it.
 */
export const DEMO_WORKFLOW = {
  "version": 1,
  "exportedAt": "2026-07-11T00:00:00.000Z",
  "name": "Automation node showcase",
  "sequences": [
    {
      "id": "seq-1-basics",
      "name": "1 · Basics & Variables",
      "order": 0,
      "steps": [
        {
          "id": "b-note",
          "type": "COMMENT",
          "name": "Read me",
          "position": {
            "x": 40,
            "y": 40
          },
          "params": {
            "commentText": "Basics: variables, generation, transforms, delay, logging & a toast. Runs with no external connection — press ▶ Start."
          }
        },
        {
          "id": "b-set",
          "type": "SET_VARIABLE",
          "name": "Set SKU",
          "position": {
            "x": 40,
            "y": 230
          },
          "params": {
            "varName": "sku",
            "varValue": "acme-1024",
            "varType": "string"
          }
        },
        {
          "id": "b-gen",
          "type": "GENERATE",
          "name": "New run id",
          "position": {
            "x": 330,
            "y": 230
          },
          "params": {
            "generateKind": "uuid",
            "generateSaveAs": "runId"
          }
        },
        {
          "id": "b-up",
          "type": "TRANSFORM",
          "name": "Uppercase SKU",
          "position": {
            "x": 620,
            "y": 230
          },
          "params": {
            "transformInput": "{{sku}}",
            "transformOp": "upper",
            "transformSaveAs": "skuUpper"
          }
        },
        {
          "id": "b-len",
          "type": "TRANSFORM",
          "name": "SKU length",
          "position": {
            "x": 910,
            "y": 230
          },
          "params": {
            "transformInput": "{{sku}}",
            "transformOp": "length",
            "transformSaveAs": "skuLen"
          }
        },
        {
          "id": "b-delay",
          "type": "DELAY",
          "name": "Pause 500ms",
          "position": {
            "x": 1200,
            "y": 230
          },
          "params": {
            "duration": 500
          }
        },
        {
          "id": "b-log",
          "type": "LOG",
          "name": "Log summary",
          "position": {
            "x": 1490,
            "y": 230
          },
          "params": {
            "logMessage": "SKU {{skuUpper}} ({{skuLen}} chars) · run {{runId}}",
            "logLevel": "info"
          }
        },
        {
          "id": "b-toast",
          "type": "NOTIFY",
          "name": "Toast done",
          "position": {
            "x": 1780,
            "y": 230
          },
          "params": {
            "notifyTitle": "Basics demo",
            "notifyMessage": "Prepared {{skuUpper}}",
            "notifyLevel": "success"
          }
        }
      ],
      "edges": [
        {
          "id": "e1",
          "from": "b-note",
          "to": "b-set",
          "sourceHandle": "out"
        },
        {
          "id": "e2",
          "from": "b-set",
          "to": "b-gen",
          "sourceHandle": "out"
        },
        {
          "id": "e3",
          "from": "b-gen",
          "to": "b-up",
          "sourceHandle": "out"
        },
        {
          "id": "e4",
          "from": "b-up",
          "to": "b-len",
          "sourceHandle": "out"
        },
        {
          "id": "e5",
          "from": "b-len",
          "to": "b-delay",
          "sourceHandle": "out"
        },
        {
          "id": "e6",
          "from": "b-delay",
          "to": "b-log",
          "sourceHandle": "out"
        },
        {
          "id": "e7",
          "from": "b-log",
          "to": "b-toast",
          "sourceHandle": "out"
        }
      ]
    },
    {
      "id": "seq-2-devices",
      "name": "2 · Devices & I/O",
      "order": 1,
      "steps": [
        {
          "id": "d-note",
          "type": "COMMENT",
          "name": "Needs a host",
          "position": {
            "x": 40,
            "y": 40
          },
          "params": {
            "commentText": "These nodes talk to real devices. Connect a host/reader first, or just open each to see how it is configured."
          }
        },
        {
          "id": "d-fixed",
          "type": "FIXED_TAG",
          "name": "Fixed reader — 5 tags",
          "position": {
            "x": 40,
            "y": 230
          },
          "params": {
            "upcList": "0361100300001, 3\n0361100300002, 2",
            "startSerial": 1,
            "antenna": "1,2",
            "rssi": "-52.0",
            "rssiRandomize": false,
            "driver": "llrp"
          }
        },
        {
          "id": "d-hh",
          "type": "HANDHELD_TAG",
          "name": "Handheld broadcast",
          "position": {
            "x": 330,
            "y": 230
          },
          "params": {
            "epcList": "{{epcs}}",
            "tagDelay": ""
          }
        },
        {
          "id": "d-ocr",
          "type": "OCR",
          "name": "Send OCR payload",
          "position": {
            "x": 620,
            "y": 230
          },
          "params": {
            "message": "{\"sku\":\"{{sku}}\",\"tags\":{{tagCount}}}"
          }
        },
        {
          "id": "d-custom",
          "type": "CUSTOM_MESSAGE",
          "name": "Custom TCP message",
          "position": {
            "x": 910,
            "y": 230
          },
          "params": {
            "port": "",
            "message": "{\"event\":\"demo\",\"epcCount\":{{tagCount}}}"
          }
        }
      ],
      "edges": [
        {
          "id": "e8",
          "from": "d-note",
          "to": "d-fixed",
          "sourceHandle": "out"
        },
        {
          "id": "e9",
          "from": "d-fixed",
          "to": "d-hh",
          "sourceHandle": "out"
        },
        {
          "id": "e10",
          "from": "d-hh",
          "to": "d-ocr",
          "sourceHandle": "out"
        },
        {
          "id": "e11",
          "from": "d-ocr",
          "to": "d-custom",
          "sourceHandle": "out"
        }
      ]
    },
    {
      "id": "seq-3-branching",
      "name": "3 · Branching (if / switch / random)",
      "order": 2,
      "steps": [
        {
          "id": "r-seed",
          "type": "SET_VARIABLE",
          "name": "Seed tagCount = 3",
          "position": {
            "x": 40,
            "y": 260
          },
          "params": {
            "varName": "tagCount",
            "varValue": "3",
            "varType": "integer"
          }
        },
        {
          "id": "r-if",
          "type": "CONDITION",
          "name": "Any tags?",
          "position": {
            "x": 330,
            "y": 260
          },
          "params": {
            "condLeft": "{{tagCount}}",
            "condOp": "gt",
            "condRight": "0"
          }
        },
        {
          "id": "r-stop",
          "type": "STOP",
          "name": "Stop — no tags",
          "position": {
            "x": 330,
            "y": 470
          },
          "params": {
            "stopScope": "sequence",
            "stopMessage": "No tags — nothing to do"
          }
        },
        {
          "id": "r-switch",
          "type": "SWITCH",
          "name": "Route by count",
          "position": {
            "x": 640,
            "y": 120
          },
          "params": {
            "switchValue": "{{tagCount}}",
            "switchCases": [
              {
                "value": "0",
                "label": "none"
              },
              {
                "value": "1",
                "label": "one"
              },
              {
                "value": "3",
                "label": "few"
              }
            ],
            "switchHasDefault": true,
            "switchCaseSensitive": false
          }
        },
        {
          "id": "r-none",
          "type": "LOG",
          "name": "Count: none",
          "position": {
            "x": 1000,
            "y": 20
          },
          "params": {
            "logMessage": "switch → none"
          }
        },
        {
          "id": "r-one",
          "type": "LOG",
          "name": "Count: one",
          "position": {
            "x": 1000,
            "y": 160
          },
          "params": {
            "logMessage": "switch → one"
          }
        },
        {
          "id": "r-assert",
          "type": "ASSERT",
          "name": "Assert > 0",
          "position": {
            "x": 1000,
            "y": 300
          },
          "params": {
            "condLeft": "{{tagCount}}",
            "condOp": "gt",
            "condRight": "0",
            "assertMessage": "expected tags but got {{tagCount}}"
          }
        },
        {
          "id": "r-many",
          "type": "LOG",
          "name": "Count: many",
          "position": {
            "x": 1000,
            "y": 460
          },
          "params": {
            "logMessage": "switch → many ({{tagCount}})"
          }
        },
        {
          "id": "r-rand",
          "type": "RANDOM",
          "name": "A/B split",
          "position": {
            "x": 1320,
            "y": 300
          },
          "params": {
            "randomBranches": [
              {
                "weight": 1,
                "label": "A"
              },
              {
                "weight": 1,
                "label": "B"
              }
            ],
            "randomSaveAs": "variant"
          }
        },
        {
          "id": "r-a",
          "type": "LOG",
          "name": "Variant A",
          "position": {
            "x": 1640,
            "y": 220
          },
          "params": {
            "logMessage": "random → A"
          }
        },
        {
          "id": "r-b",
          "type": "LOG",
          "name": "Variant B",
          "position": {
            "x": 1640,
            "y": 380
          },
          "params": {
            "logMessage": "random → B"
          }
        }
      ],
      "edges": [
        {
          "id": "e12",
          "from": "r-seed",
          "to": "r-if",
          "sourceHandle": "out"
        },
        {
          "id": "e13",
          "from": "r-if",
          "to": "r-switch",
          "sourceHandle": "true"
        },
        {
          "id": "e14",
          "from": "r-if",
          "to": "r-stop",
          "sourceHandle": "false"
        },
        {
          "id": "e15",
          "from": "r-switch",
          "to": "r-none",
          "sourceHandle": "case-0"
        },
        {
          "id": "e16",
          "from": "r-switch",
          "to": "r-one",
          "sourceHandle": "case-1"
        },
        {
          "id": "e17",
          "from": "r-switch",
          "to": "r-assert",
          "sourceHandle": "case-2"
        },
        {
          "id": "e18",
          "from": "r-switch",
          "to": "r-many",
          "sourceHandle": "default"
        },
        {
          "id": "e19",
          "from": "r-assert",
          "to": "r-rand",
          "sourceHandle": "out"
        },
        {
          "id": "e20",
          "from": "r-rand",
          "to": "r-a",
          "sourceHandle": "branch-0"
        },
        {
          "id": "e21",
          "from": "r-rand",
          "to": "r-b",
          "sourceHandle": "branch-1"
        }
      ]
    },
    {
      "id": "seq-4-loops",
      "name": "4 · Loops & sub-sequences",
      "order": 3,
      "steps": [
        {
          "id": "l-list",
          "type": "SET_VARIABLE",
          "name": "List of SKUs",
          "position": {
            "x": 40,
            "y": 240
          },
          "params": {
            "varName": "skuList",
            "varValue": "apple\nbanana\ncherry",
            "varType": "array"
          }
        },
        {
          "id": "l-each",
          "type": "FOR_EACH",
          "name": "For each SKU",
          "position": {
            "x": 330,
            "y": 240
          },
          "params": {
            "forEachSource": "{{skuList}}",
            "forEachItemAs": "sku",
            "forEachIndexAs": "idx",
            "forEachSequenceId": "seq-6-foreach-body",
            "forEachMax": 100
          }
        },
        {
          "id": "l-loop",
          "type": "LOOP_N",
          "name": "Repeat 3×",
          "position": {
            "x": 620,
            "y": 240
          },
          "params": {
            "loopCount": "3",
            "loopIndexAs": "i",
            "loopSequenceId": "seq-7-loop-body",
            "loopMax": 100
          }
        },
        {
          "id": "l-call",
          "type": "CALL_SEQUENCE",
          "name": "Call shared routine",
          "position": {
            "x": 910,
            "y": 240
          },
          "params": {
            "callSequenceId": "seq-8-shared"
          }
        },
        {
          "id": "l-wait",
          "type": "WAIT_UNTIL",
          "name": "Wait for ready",
          "position": {
            "x": 1200,
            "y": 240
          },
          "params": {
            "condLeft": "{{ready}}",
            "condOp": "isTrue",
            "waitTimeoutMs": 2000,
            "waitPollMs": 250,
            "waitOnTimeout": "continue"
          }
        }
      ],
      "edges": [
        {
          "id": "e22",
          "from": "l-list",
          "to": "l-each",
          "sourceHandle": "out"
        },
        {
          "id": "e23",
          "from": "l-each",
          "to": "l-loop",
          "sourceHandle": "out"
        },
        {
          "id": "e24",
          "from": "l-loop",
          "to": "l-call",
          "sourceHandle": "out"
        },
        {
          "id": "e25",
          "from": "l-call",
          "to": "l-wait",
          "sourceHandle": "out"
        }
      ]
    },
    {
      "id": "seq-5-integrations",
      "name": "5 · Integrations (DB / HTTP / Code / Script / Edge)",
      "order": 4,
      "steps": [
        {
          "id": "x-note",
          "type": "COMMENT",
          "name": "Needs live services",
          "position": {
            "x": 40,
            "y": 40
          },
          "params": {
            "commentText": "These reach out to MySQL, the network, or the Edge API. Configure connections (Database / Edge tabs) then run, or inspect for reference."
          }
        },
        {
          "id": "x-epc",
          "type": "SET_VARIABLE",
          "name": "Seed EPC",
          "position": {
            "x": 40,
            "y": 240
          },
          "params": {
            "varName": "epc",
            "varValue": "3034F5C0000000000000012A",
            "varType": "string"
          }
        },
        {
          "id": "x-http",
          "type": "HTTP_REQUEST",
          "name": "GET health",
          "position": {
            "x": 330,
            "y": 240
          },
          "params": {
            "httpMethod": "GET",
            "httpUrl": "http://{{host}}:8081/health",
            "httpHeaders": "Accept: application/json",
            "httpSaveStatusAs": "httpStatus",
            "httpSaveBodyAs": "httpBody",
            "httpFailOnError": false
          }
        },
        {
          "id": "x-code",
          "type": "CODE",
          "name": "Compute in JS",
          "position": {
            "x": 620,
            "y": 240
          },
          "params": {
            "codeLanguage": "javascript",
            "codeSource": "// Derive values from the run variables.\nconst n = Number(vars.tagCount || 0)\nreturn { doubled: n * 2, note: `epc ${vars.epc}` }"
          }
        },
        {
          "id": "x-dbq",
          "type": "DB_QUERY",
          "name": "Lookup inventory",
          "position": {
            "x": 910,
            "y": 240
          },
          "params": {
            "dbSql": "SELECT COUNT(*) AS cnt FROM inventory WHERE epc = '{{epc}}'",
            "dbSaveAs": "invCount",
            "dbSaveColumn": "cnt",
            "dbSaveRowIndex": 0
          }
        },
        {
          "id": "x-dbe",
          "type": "DB_EXEC",
          "name": "Touch last_seen",
          "position": {
            "x": 1200,
            "y": 240
          },
          "params": {
            "dbSql": "UPDATE inventory SET last_seen = NOW() WHERE epc = '{{epc}}'",
            "dbSaveAffectedAs": "rowsAffected"
          }
        },
        {
          "id": "x-script",
          "type": "RUN_SCRIPT",
          "name": "Run script",
          "position": {
            "x": 1490,
            "y": 240
          },
          "params": {
            "scriptInline": true,
            "scriptInlineText": "Write-Output \"epc=$env:ZEUS_EPC tags=$env:ZEUS_TAGCOUNT\"",
            "scriptArgs": "",
            "scriptTimeoutMs": 30000,
            "scriptSaveStdoutAs": "scriptOut",
            "scriptFailOnNonZero": false
          }
        },
        {
          "id": "x-block",
          "type": "EDGE_BLOCK",
          "name": "Invoke edge block",
          "position": {
            "x": 1780,
            "y": 240
          },
          "params": {
            "edgeBlockName": "",
            "edgeParams": {},
            "edgeParamOrder": []
          }
        },
        {
          "id": "x-proc",
          "type": "EDGE_PROCESS",
          "name": "Start edge process",
          "position": {
            "x": 2070,
            "y": 240
          },
          "params": {
            "edgeProcessName": "",
            "edgeProcessAction": "start"
          }
        }
      ],
      "edges": [
        {
          "id": "e26",
          "from": "x-note",
          "to": "x-epc",
          "sourceHandle": "out"
        },
        {
          "id": "e27",
          "from": "x-epc",
          "to": "x-http",
          "sourceHandle": "out"
        },
        {
          "id": "e28",
          "from": "x-http",
          "to": "x-code",
          "sourceHandle": "out"
        },
        {
          "id": "e29",
          "from": "x-code",
          "to": "x-dbq",
          "sourceHandle": "out"
        },
        {
          "id": "e30",
          "from": "x-dbq",
          "to": "x-dbe",
          "sourceHandle": "out"
        },
        {
          "id": "e31",
          "from": "x-dbe",
          "to": "x-script",
          "sourceHandle": "out"
        },
        {
          "id": "e32",
          "from": "x-script",
          "to": "x-block",
          "sourceHandle": "out"
        },
        {
          "id": "e33",
          "from": "x-block",
          "to": "x-proc",
          "sourceHandle": "out"
        }
      ]
    },
    {
      "id": "seq-6-foreach-body",
      "name": "6 · (sub) Per-item body",
      "order": 5,
      "steps": [
        {
          "id": "p-log",
          "type": "LOG",
          "name": "Log item",
          "position": {
            "x": 40,
            "y": 120
          },
          "params": {
            "logMessage": "item #{{idx}} → {{sku}}"
          }
        },
        {
          "id": "p-up",
          "type": "TRANSFORM",
          "name": "Uppercase item",
          "position": {
            "x": 330,
            "y": 120
          },
          "params": {
            "transformInput": "{{sku}}",
            "transformOp": "upper",
            "transformSaveAs": "skuUp"
          }
        }
      ],
      "edges": [
        {
          "id": "e34",
          "from": "p-log",
          "to": "p-up",
          "sourceHandle": "out"
        }
      ]
    },
    {
      "id": "seq-7-loop-body",
      "name": "7 · (sub) Loop body",
      "order": 6,
      "steps": [
        {
          "id": "q-log",
          "type": "LOG",
          "name": "Iteration",
          "position": {
            "x": 40,
            "y": 120
          },
          "params": {
            "logMessage": "loop iteration {{i}}"
          }
        }
      ],
      "edges": []
    },
    {
      "id": "seq-8-shared",
      "name": "8 · (sub) Shared routine",
      "order": 7,
      "steps": [
        {
          "id": "s-ready",
          "type": "SET_VARIABLE",
          "name": "Mark ready",
          "position": {
            "x": 40,
            "y": 120
          },
          "params": {
            "varName": "ready",
            "varValue": "true",
            "varType": "boolean"
          }
        },
        {
          "id": "s-toast",
          "type": "NOTIFY",
          "name": "Routine ran",
          "position": {
            "x": 330,
            "y": 120
          },
          "params": {
            "notifyMessage": "Shared routine complete",
            "notifyLevel": "info"
          }
        }
      ],
      "edges": [
        {
          "id": "e35",
          "from": "s-ready",
          "to": "s-toast",
          "sourceHandle": "out"
        }
      ]
    },
    {
      "id": "seq-9-files",
      "name": "9 · Files & Storage",
      "order": 8,
      "steps": [
        {
          "id": "f-list",
          "type": "FILE_LIST",
          "name": "Scan files",
          "position": {
            "x": 40,
            "y": 120
          },
          "params": {
            "storageTarget": "local",
            "filePath": "./data",
            "fileGlob": "*.csv",
            "fileRecursive": false,
            "fileSaveListAs": "files",
            "fileSaveCountAs": "fileCount",
            "fileSaveFirstAs": "firstFile"
          }
        },
        {
          "id": "f-read",
          "type": "FILE_READ",
          "name": "Read input",
          "position": {
            "x": 330,
            "y": 120
          },
          "params": {
            "storageTarget": "local",
            "filePath": "./data/sample.csv",
            "fileEncoding": "utf-8",
            "fileSaveAs": "content",
            "fileSaveSizeAs": "size"
          }
        },
        {
          "id": "f-write",
          "type": "FILE_WRITE",
          "name": "Write output",
          "position": {
            "x": 620,
            "y": 120
          },
          "params": {
            "storageTarget": "local",
            "filePath": "./data/output.txt",
            "fileContent": "Processed content: {{content}}",
            "fileAppend": false
          }
        }
      ],
      "edges": [
        {
          "id": "e36",
          "from": "f-list",
          "to": "f-read",
          "sourceHandle": "out"
        },
        {
          "id": "e37",
          "from": "f-read",
          "to": "f-write",
          "sourceHandle": "out"
        }
      ]
    },
    {
      "id": "seq-10-power-platform",
      "name": "10 · DevOps, Parallel & Desktop",
      "order": 9,
      "steps": [
        {
          "id": "p-dt",
          "type": "DATETIME",
          "name": "Stamp ISO",
          "position": { "x": 40, "y": 140 },
          "params": {
            "dtOp": "now",
            "dtFormat": "ISO",
            "dtSaveAs": "runTs"
          }
        },
        {
          "id": "p-crypto",
          "type": "CRYPTO_HASH",
          "name": "Sign Payload",
          "position": { "x": 330, "y": 140 },
          "params": {
            "cryptoOp": "sha256",
            "cryptoInput": "zeus:{{runTs}}",
            "cryptoSaveAs": "runHash"
          }
        },
        {
          "id": "p-csv",
          "type": "CSV_JSON",
          "name": "Parse CSV Rows",
          "position": { "x": 620, "y": 140 },
          "params": {
            "csvJsonOp": "csvToJson",
            "csvJsonInput": "svc,status\napi,ok",
            "csvDelimiter": ",",
            "csvHasHeader": true,
            "csvJsonSaveAs": "svcRows"
          }
        },
        {
          "id": "p-fork",
          "type": "PARALLEL_BRANCH",
          "name": "Parallel Checks",
          "position": { "x": 910, "y": 140 },
          "params": {
            "parallelBranches": [{ "label": "Net Probe" }, { "label": "SSH + WS" }],
            "parallelWaitMode": "all"
          }
        },
        {
          "id": "p-probe",
          "type": "PING_PORT",
          "name": "Probe API Port",
          "position": { "x": 1220, "y": 60 },
          "params": {
            "probeMode": "tcp",
            "probeHost": "{{host}}",
            "probePort": "80",
            "probeSaveAliveAs": "portAlive",
            "probeFailIfDown": false
          }
        },
        {
          "id": "p-ssh",
          "type": "SSH_EXEC",
          "name": "Check Remote Uptime",
          "position": { "x": 1220, "y": 220 },
          "params": {
            "sshHost": "{{host}}",
            "sshPort": "22",
            "sshUser": "ops",
            "sshCommand": "uptime",
            "sshSaveStdoutAs": "sshOut"
          }
        },
        {
          "id": "p-ws",
          "type": "WEBSOCKET",
          "name": "Ping WebSocket",
          "position": { "x": 1520, "y": 220 },
          "params": {
            "wsUrl": "wss://echo.websocket.events",
            "wsSendMessage": "{{runHash}}",
            "wsWaitForMessage": true,
            "wsSaveAs": "wsReply"
          }
        },
        {
          "id": "p-prompt",
          "type": "PROMPT_INPUT",
          "name": "Approve Notify",
          "position": { "x": 1220, "y": 380 },
          "params": {
            "promptMode": "confirm",
            "promptTitle": "Send Status Alert?",
            "promptMessage": "Health check finished at {{runTs}}",
            "promptSaveAs": "approved"
          }
        },
        {
          "id": "p-webhook",
          "type": "WEBHOOK_SEND",
          "name": "Post Slack Summary",
          "position": { "x": 1520, "y": 380 },
          "params": {
            "webhookPreset": "slack",
            "webhookUrl": "https://hooks.slack.com/services/T00/B00/XXX",
            "webhookTitle": "Zeus Check",
            "webhookMessage": "Hash {{runHash}}",
            "webhookFailOnError": false
          }
        },
        {
          "id": "p-clip",
          "type": "CLIPBOARD",
          "name": "Copy Digest",
          "position": { "x": 1820, "y": 380 },
          "params": {
            "clipboardMode": "write",
            "clipboardText": "{{runHash}}"
          }
        },
        {
          "id": "p-open",
          "type": "OPEN_APP",
          "name": "Open Status Page",
          "position": { "x": 2110, "y": 380 },
          "params": {
            "openMode": "url",
            "openTarget": "https://example.com/status"
          }
        }
      ],
      "edges": [
        { "id": "pe1", "from": "p-dt", "to": "p-crypto", "sourceHandle": "out" },
        { "id": "pe2", "from": "p-crypto", "to": "p-csv", "sourceHandle": "out" },
        { "id": "pe3", "from": "p-csv", "to": "p-fork", "sourceHandle": "out" },
        { "id": "pe4", "from": "p-fork", "to": "p-probe", "sourceHandle": "branch-0" },
        { "id": "pe5", "from": "p-fork", "to": "p-ssh", "sourceHandle": "branch-1" },
        { "id": "pe6", "from": "p-ssh", "to": "p-ws", "sourceHandle": "out" },
        { "id": "pe7", "from": "p-fork", "to": "p-prompt", "sourceHandle": "done" },
        { "id": "pe8", "from": "p-prompt", "to": "p-webhook", "sourceHandle": "out" },
        { "id": "pe9", "from": "p-webhook", "to": "p-clip", "sourceHandle": "out" },
        { "id": "pe10", "from": "p-clip", "to": "p-open", "sourceHandle": "out" }
      ]
    },
    {
      "id": "extra-showcase",
      "name": "Extended Automation Showcase",
      "order": 3,
      "steps": [
        { "id": "x-kv", "type": "KV_STORE", "name": "KV Counter", "position": { "x": 80, "y": 140 }, "params": { "kvOp": "incr", "kvNamespace": "demo", "kvKey": "runs", "kvValue": "1", "kvSaveAs": "runCount" } },
        { "id": "x-rl", "type": "RATE_LIMIT", "name": "Throttle Alerts", "position": { "x": 360, "y": 140 }, "params": { "rlMode": "rateLimit", "rlKey": "demoAlert", "rlMaxHits": 5, "rlWindowSec": 60, "rlOnExceed": "setVar", "rlSaveAs": "limited" } },
        { "id": "x-sys", "type": "SYSTEM_INFO", "name": "System Health", "position": { "x": 640, "y": 140 }, "params": { "sysInfoMetric": "summary", "sysInfoSaveAs": "sysInfo" } },
        { "id": "x-git", "type": "GIT", "name": "Git Status", "position": { "x": 920, "y": 140 }, "params": { "gitOp": "status", "gitRepoPath": ".", "gitSaveAs": "gitOut" } },
        { "id": "x-docker", "type": "DOCKER", "name": "List Containers", "position": { "x": 1200, "y": 140 }, "params": { "dockerOp": "ps", "dockerSaveAs": "containers" } },
        { "id": "x-ai", "type": "AI_PROMPT", "name": "AI Summary", "position": { "x": 1480, "y": 140 }, "params": { "aiProvider": "gemini", "aiModel": "gemini-3.8-flash", "aiApiKey": "{{secret.GEMINI_API_KEY}}", "aiPrompt": "Summarize run {{runCount}}", "aiSaveAs": "aiSummary" } },
        { "id": "x-cmp", "type": "COMPARE", "name": "Diff Snapshot", "position": { "x": 80, "y": 320 }, "params": { "compareMode": "text", "compareLeft": "before", "compareRight": "after", "compareSaveAs": "diffOut" } },
        { "id": "x-sheet", "type": "SPREADSHEET", "name": "Export Excel", "position": { "x": 360, "y": 320 }, "params": { "sheetBackend": "excel", "excelOp": "write", "sheetPath": "report.xlsx", "sheetName": "Runs", "sheetDataJson": "[{\"run\":\"{{runCount}}\"}]", "sheetSaveAs": "sheetRes" } },
        { "id": "x-report", "type": "REPORT", "name": "Generate HTML Report", "position": { "x": 640, "y": 320 }, "params": { "reportTitle": "Automation Report", "reportSections": "{{aiSummary}}", "reportFormat": "html", "reportOutputPath": "report.html", "reportSavePathAs": "reportPath" } },
        { "id": "x-zip", "type": "ARCHIVE", "name": "Zip Artifacts", "position": { "x": 920, "y": 320 }, "params": { "archiveOp": "zip", "archiveSourcePath": "report.html", "archiveDestPath": "report.zip", "archiveSaveAs": "zipRes" } },
        { "id": "x-shot", "type": "SCREENSHOT", "name": "Capture Screen", "position": { "x": 1200, "y": 320 }, "params": { "screenshotMode": "screenshot", "screenshotDisplayIndex": 0, "screenshotSaveAs": "shotPath" } },
        { "id": "x-browser", "type": "BROWSER", "name": "Headless Check", "position": { "x": 1480, "y": 320 }, "params": { "browserUrl": "https://example.com", "browserScript": "extract h1 -> heading", "browserHeadless": true, "browserSaveAs": "web" } },
        { "id": "x-mqtt", "type": "MQTT", "name": "MQTT Publish", "position": { "x": 80, "y": 500 }, "params": { "mqttOp": "publish", "mqttUrl": "mqtt://localhost:1883", "mqttTopic": "zeus/runs", "mqttPayload": "{{runCount}}" } },
        { "id": "x-redis", "type": "REDIS", "name": "Redis Counter", "position": { "x": 360, "y": 500 }, "params": { "redisOp": "incr", "redisUrl": "redis://127.0.0.1:6379", "redisKey": "zeus:runs", "redisSaveAs": "redisVal" } },
        { "id": "x-kafka", "type": "KAFKA", "name": "Kafka Produce", "position": { "x": 640, "y": 500 }, "params": { "kafkaOp": "produce", "kafkaBrokers": "localhost:9092", "kafkaTopic": "zeus-events", "kafkaValue": "{{aiSummary}}", "kafkaSaveAs": "kafkaRes" } },
        { "id": "x-email", "type": "EMAIL", "name": "Send Report Email", "position": { "x": 920, "y": 500 }, "params": { "emailMode": "smtp_send", "emailHost": "smtp.gmail.com", "emailPort": 587, "emailTo": "ops@example.com", "emailSubject": "Run #{{runCount}}", "emailBody": "{{aiSummary}}" } },
        { "id": "x-speak", "type": "SPEAK", "name": "Announce Result", "position": { "x": 1200, "y": 500 }, "params": { "speakText": "Workflow run {{runCount}} finished", "speakWait": false } },
        { "id": "x-wait", "type": "WAIT_EVENT", "name": "Manual Gate", "position": { "x": 1480, "y": 500 }, "params": { "waitEventMode": "manual", "waitManualMessage": "Click Resume to finish showcase", "waitTimeoutMs": 30000, "waitSavePrefix": "gate" } }
      ],
      "edges": [
        { "id": "xe1", "from": "x-kv", "to": "x-rl", "sourceHandle": "out" },
        { "id": "xe2", "from": "x-rl", "to": "x-sys", "sourceHandle": "out" },
        { "id": "xe3", "from": "x-sys", "to": "x-git", "sourceHandle": "out" },
        { "id": "xe4", "from": "x-git", "to": "x-docker", "sourceHandle": "out" },
        { "id": "xe5", "from": "x-docker", "to": "x-ai", "sourceHandle": "out" },
        { "id": "xe6", "from": "x-ai", "to": "x-cmp", "sourceHandle": "out" },
        { "id": "xe7", "from": "x-cmp", "to": "x-sheet", "sourceHandle": "out" },
        { "id": "xe8", "from": "x-sheet", "to": "x-report", "sourceHandle": "out" },
        { "id": "xe9", "from": "x-report", "to": "x-zip", "sourceHandle": "out" },
        { "id": "xe10", "from": "x-zip", "to": "x-shot", "sourceHandle": "out" },
        { "id": "xe11", "from": "x-shot", "to": "x-browser", "sourceHandle": "out" },
        { "id": "xe12", "from": "x-browser", "to": "x-mqtt", "sourceHandle": "out" },
        { "id": "xe13", "from": "x-mqtt", "to": "x-redis", "sourceHandle": "out" },
        { "id": "xe14", "from": "x-redis", "to": "x-kafka", "sourceHandle": "out" },
        { "id": "xe15", "from": "x-kafka", "to": "x-email", "sourceHandle": "out" },
        { "id": "xe16", "from": "x-email", "to": "x-speak", "sourceHandle": "out" },
        { "id": "xe17", "from": "x-speak", "to": "x-wait", "sourceHandle": "out" }
      ]
    },
    {
      "id": "n8n-data-triggers-showcase",
      "name": "5 · Triggers, Data Shaping & Cloud Files",
      "order": 4,
      "folder": "Showcase",
      "tags": ["n8n", "data", "files"],
      "steps": [
        { "id": "nt-manual", "type": "TRIGGER_MANUAL", "name": "Manual Start", "position": { "x": 60, "y": 80 }, "params": { "triggerSamplePayload": "{\"orders\":[{\"id\":1,\"status\":\"active\",\"amount\":40},{\"id\":2,\"status\":\"closed\",\"amount\":25},{\"id\":1,\"status\":\"active\",\"amount\":40}]}", "triggerSaveAs": "triggerData" } },
        { "id": "nt-cron", "type": "TRIGGER_CRON", "name": "Every 5 Min", "position": { "x": 60, "y": 240 }, "params": { "triggerCronExpr": "*/5 * * * *", "triggerSaveAs": "cronData" } },
        { "id": "nt-hook", "type": "TRIGGER_WEBHOOK", "name": "Incoming Hook", "position": { "x": 60, "y": 400 }, "params": { "triggerWebhookPath": "/hook/orders", "triggerWebhookPort": 8989, "triggerWebhookMethod": "POST", "triggerSaveAs": "hookData" } },
        { "id": "nt-watch", "type": "TRIGGER_FILE_WATCH", "name": "Watch Exports", "position": { "x": 60, "y": 560 }, "params": { "triggerWatchPath": "/exports", "triggerWatchPattern": "*.csv", "triggerWatchEvents": "add", "triggerSaveAs": "watchData" } },
        { "id": "nt-split", "type": "DATA_SPLIT", "name": "Extract Orders", "position": { "x": 380, "y": 80 }, "params": { "dataInput": "{{triggerData}}", "dataField": "orders", "dataSaveAs": "orders" } },
        { "id": "nt-dedupe", "type": "DATA_DEDUPLICATE", "name": "Dedupe by ID", "position": { "x": 680, "y": 80 }, "params": { "dataInput": "{{orders}}", "dataField": "id", "dataSaveAs": "uniqueOrders" } },
        { "id": "nt-filter", "type": "DATA_FILTER", "name": "Active Only", "position": { "x": 980, "y": 80 }, "params": { "dataInput": "{{uniqueOrders}}", "dataField": "status", "dataOperator": "eq", "dataValue": "active", "dataSaveAs": "activeOrders" } },
        { "id": "nt-sort", "type": "DATA_SORT", "name": "Sort by Amount", "position": { "x": 1280, "y": 80 }, "params": { "dataInput": "{{activeOrders}}", "dataField": "amount", "dataSortDir": "desc", "dataSortNumeric": true, "dataSaveAs": "sortedOrders" } },
        { "id": "nt-merge", "type": "DATA_MERGE", "name": "Merge Batch", "position": { "x": 1580, "y": 80 }, "params": { "dataInput": "{{sortedOrders}}", "dataInputB": "[]", "dataMergeMode": "append", "dataSaveAs": "mergedOrders" } },
        { "id": "nt-agg", "type": "DATA_AGGREGATE", "name": "Total Revenue", "position": { "x": 1880, "y": 80 }, "params": { "dataInput": "{{mergedOrders}}", "dataField": "amount", "dataAggOp": "sum", "dataSaveAs": "totalRevenue" } },
        { "id": "nt-sftp", "type": "SFTP_TRANSFER", "name": "List SFTP Dir", "position": { "x": 380, "y": 320 }, "params": { "sftpOp": "list", "sftpHost": "{{host}}", "sftpPort": 22, "sftpRemotePath": "/", "sftpSaveAs": "sftpFiles" } },
        { "id": "nt-s3", "type": "S3_OBJECT", "name": "List S3 Bucket", "position": { "x": 680, "y": 320 }, "params": { "s3Op": "list", "s3Bucket": "my-bucket", "s3Region": "eu-west-1", "s3Key": "", "s3SaveAs": "s3Files" } }
      ],
      "edges": [
        { "id": "nte1", "from": "nt-manual", "to": "nt-split", "sourceHandle": "out" },
        { "id": "nte2", "from": "nt-split", "to": "nt-dedupe", "sourceHandle": "out" },
        { "id": "nte3", "from": "nt-dedupe", "to": "nt-filter", "sourceHandle": "out" },
        { "id": "nte4", "from": "nt-filter", "to": "nt-sort", "sourceHandle": "out" },
        { "id": "nte5", "from": "nt-sort", "to": "nt-merge", "sourceHandle": "out" },
        { "id": "nte6", "from": "nt-merge", "to": "nt-agg", "sourceHandle": "out" }
      ]
    }
  ]
} as const
