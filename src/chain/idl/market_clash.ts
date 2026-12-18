/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/market_clash.json`.
 */
export type MarketClash = {
  "address": "9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4",
  "metadata": {
    "name": "marketClash",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Market Clash onchain program"
  },
  "instructions": [
    {
      "name": "advance",
      "discriminator": [
        7,
        56,
        108,
        201,
        36,
        20,
        57,
        89
      ],
      "accounts": [
        {
          "name": "signer",
          "signer": true
        },
        {
          "name": "matchAccount",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "cancelMatch",
      "discriminator": [
        142,
        136,
        247,
        45,
        92,
        112,
        180,
        83
      ],
      "accounts": [
        {
          "name": "creator",
          "writable": true,
          "signer": true,
          "relations": [
            "matchAccount"
          ]
        },
        {
          "name": "matchAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  97,
                  116,
                  99,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "creator"
              },
              {
                "kind": "account",
                "path": "matchAccount.nonce",
                "account": "match"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "matchAccount"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "claimReward",
      "discriminator": [
        149,
        95,
        181,
        242,
        94,
        90,
        158,
        162
      ],
      "accounts": [
        {
          "name": "winner",
          "writable": true,
          "signer": true
        },
        {
          "name": "matchAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  97,
                  116,
                  99,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "matchAccount.creator",
                "account": "match"
              },
              {
                "kind": "account",
                "path": "matchAccount.nonce",
                "account": "match"
              }
            ]
          }
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "winner"
              }
            ]
          }
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "mintAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  105,
                  110,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "mint",
          "writable": true,
          "signer": true
        },
        {
          "name": "tokenAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "winner"
              },
              {
                "kind": "account",
                "path": "tokenProgram"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "card",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  114,
                  100
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "claimStarterCard",
      "discriminator": [
        174,
        164,
        57,
        68,
        54,
        160,
        158,
        247
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "profile"
          ]
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "mintAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  105,
                  110,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "mint",
          "writable": true,
          "signer": true
        },
        {
          "name": "tokenAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "authority"
              },
              {
                "kind": "account",
                "path": "tokenProgram"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "card",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  114,
                  100
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "slot",
          "type": "u8"
        }
      ]
    },
    {
      "name": "commitMove",
      "discriminator": [
        27,
        16,
        69,
        212,
        175,
        110,
        123,
        189
      ],
      "accounts": [
        {
          "name": "signer",
          "signer": true
        },
        {
          "name": "matchAccount",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "round",
          "type": "u8"
        },
        {
          "name": "commitment",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    },
    {
      "name": "createMatch",
      "discriminator": [
        107,
        2,
        184,
        145,
        70,
        142,
        17,
        165
      ],
      "accounts": [
        {
          "name": "creator",
          "writable": true,
          "signer": true
        },
        {
          "name": "profile",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "creator"
              }
            ]
          }
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "matchAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  97,
                  116,
                  99,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "creator"
              },
              {
                "kind": "arg",
                "path": "args.nonce"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "matchAccount"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "args",
          "type": {
            "defined": {
              "name": "createMatchArgs"
            }
          }
        }
      ]
    },
    {
      "name": "createProfile",
      "discriminator": [
        225,
        205,
        234,
        143,
        17,
        186,
        50,
        220
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "delegateMatch",
      "discriminator": [
        30,
        116,
        9,
        69,
        147,
        61,
        133,
        238
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "bufferMatchAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  117,
                  102,
                  102,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "matchAccount"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                126,
                201,
                109,
                96,
                67,
                233,
                240,
                128,
                113,
                43,
                207,
                208,
                79,
                13,
                159,
                8,
                119,
                35,
                52,
                100,
                84,
                100,
                146,
                139,
                156,
                84,
                117,
                137,
                103,
                58,
                160,
                113
              ]
            }
          }
        },
        {
          "name": "delegationRecordMatchAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "matchAccount"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "delegationMetadataMatchAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110,
                  45,
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "matchAccount"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "matchAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  97,
                  116,
                  99,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "creator"
              },
              {
                "kind": "arg",
                "path": "nonce"
              }
            ]
          }
        },
        {
          "name": "creator"
        },
        {
          "name": "ownerProgram",
          "address": "9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4"
        },
        {
          "name": "delegationProgram",
          "address": "DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "nonce",
          "type": "u64"
        }
      ]
    },
    {
      "name": "finishMatch",
      "discriminator": [
        65,
        193,
        5,
        71,
        16,
        64,
        11,
        186
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "matchAccount",
          "writable": true
        },
        {
          "name": "magicProgram",
          "address": "Magic11111111111111111111111111111111111111"
        },
        {
          "name": "magicContext",
          "writable": true,
          "address": "MagicContext1111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "initializeConfig",
      "discriminator": [
        208,
        127,
        21,
        1,
        194,
        190,
        196,
        70
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true,
          "address": "8ttfqCTZUd2cynZsUhrrGxJU873zeJCgiGTZWJCxk83d"
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "metadataBaseUri",
          "type": "string"
        },
        {
          "name": "validators",
          "type": {
            "vec": "pubkey"
          }
        }
      ]
    },
    {
      "name": "joinMatch",
      "discriminator": [
        244,
        8,
        47,
        130,
        192,
        59,
        179,
        44
      ],
      "accounts": [
        {
          "name": "opponent",
          "writable": true,
          "signer": true
        },
        {
          "name": "profile",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "opponent"
              }
            ]
          }
        },
        {
          "name": "matchAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  97,
                  116,
                  99,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "matchAccount.creator",
                "account": "match"
              },
              {
                "kind": "account",
                "path": "matchAccount.nonce",
                "account": "match"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "matchAccount"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "matchId",
          "type": "u64"
        },
        {
          "name": "sessionKey",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "processUndelegation",
      "discriminator": [
        196,
        28,
        41,
        206,
        48,
        37,
        51,
        167
      ],
      "accounts": [
        {
          "name": "baseAccount",
          "writable": true
        },
        {
          "name": "buffer",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  117,
                  110,
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  101,
                  45,
                  98,
                  117,
                  102,
                  102,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "baseAccount"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                181,
                183,
                0,
                225,
                242,
                87,
                58,
                192,
                204,
                6,
                34,
                1,
                52,
                74,
                207,
                151,
                184,
                53,
                6,
                235,
                140,
                229,
                25,
                152,
                204,
                98,
                126,
                24,
                147,
                128,
                167,
                62
              ]
            }
          }
        },
        {
          "name": "payer",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "accountSeeds",
          "type": {
            "vec": "bytes"
          }
        }
      ]
    },
    {
      "name": "requestSeed",
      "discriminator": [
        162,
        96,
        174,
        50,
        178,
        77,
        115,
        152
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "matchAccount",
          "writable": true
        },
        {
          "name": "oracleQueue",
          "writable": true
        },
        {
          "name": "programIdentity",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  100,
                  101,
                  110,
                  116,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "vrfProgram",
          "address": "Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz"
        },
        {
          "name": "slotHashes",
          "address": "SysvarS1otHashes111111111111111111111111111"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "revealMove",
      "discriminator": [
        30,
        133,
        198,
        26,
        106,
        44,
        55,
        149
      ],
      "accounts": [
        {
          "name": "signer",
          "signer": true
        },
        {
          "name": "matchAccount",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "round",
          "type": "u8"
        },
        {
          "name": "card",
          "type": "u8"
        },
        {
          "name": "direction",
          "type": "u8"
        },
        {
          "name": "salt",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    },
    {
      "name": "rotateSessionKey",
      "discriminator": [
        141,
        28,
        137,
        234,
        221,
        140,
        7,
        22
      ],
      "accounts": [
        {
          "name": "player",
          "signer": true
        },
        {
          "name": "matchAccount",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "newKey",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "seedCallback",
      "discriminator": [
        232,
        222,
        68,
        43,
        128,
        141,
        0,
        65
      ],
      "accounts": [
        {
          "name": "vrfProgramIdentity",
          "docs": [
            "Scoped VRF identity PDA, bound to this program. Its presence as a signer proves",
            "the callback was issued by the VRF program for this program."
          ],
          "signer": true,
          "address": "EArxXdaj1kEdWWea5ZJnFwV63zo6q1vZ32LjjxW23r6e"
        },
        {
          "name": "matchAccount",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "randomness",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "nonce",
          "type": "u64"
        }
      ]
    },
    {
      "name": "settleMatch",
      "discriminator": [
        71,
        124,
        117,
        96,
        191,
        217,
        116,
        24
      ],
      "accounts": [
        {
          "name": "caller",
          "signer": true
        },
        {
          "name": "matchAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  97,
                  116,
                  99,
                  104
                ]
              },
              {
                "kind": "account",
                "path": "matchAccount.creator",
                "account": "match"
              },
              {
                "kind": "account",
                "path": "matchAccount.nonce",
                "account": "match"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "matchAccount"
              }
            ]
          }
        },
        {
          "name": "playerOne",
          "docs": [
            "player who reassigns their wallet to another program must not be able to block",
            "settlement, and a system transfer may credit any writable account."
          ],
          "writable": true
        },
        {
          "name": "playerTwo",
          "writable": true
        },
        {
          "name": "profileOne",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "matchAccount.players0",
                "account": "match"
              }
            ]
          }
        },
        {
          "name": "profileTwo",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "matchAccount.players1",
                "account": "match"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "updateConfig",
      "discriminator": [
        29,
        158,
        252,
        191,
        10,
        83,
        219,
        99
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "metadataBaseUri",
          "type": {
            "option": "string"
          }
        },
        {
          "name": "validators",
          "type": {
            "option": {
              "vec": "pubkey"
            }
          }
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "card",
      "discriminator": [
        166,
        250,
        46,
        230,
        152,
        63,
        140,
        182
      ]
    },
    {
      "name": "config",
      "discriminator": [
        155,
        12,
        170,
        224,
        30,
        250,
        204,
        130
      ]
    },
    {
      "name": "match",
      "discriminator": [
        236,
        63,
        169,
        38,
        15,
        56,
        196,
        162
      ]
    },
    {
      "name": "profile",
      "discriminator": [
        184,
        101,
        165,
        188,
        95,
        63,
        127,
        188
      ]
    }
  ],
  "events": [
    {
      "name": "cardMinted",
      "discriminator": [
        239,
        123,
        46,
        17,
        150,
        74,
        63,
        30
      ]
    },
    {
      "name": "matchCreated",
      "discriminator": [
        151,
        176,
        11,
        24,
        34,
        225,
        227,
        16
      ]
    },
    {
      "name": "matchJoined",
      "discriminator": [
        94,
        7,
        113,
        154,
        236,
        126,
        100,
        39
      ]
    },
    {
      "name": "matchSettled",
      "discriminator": [
        243,
        201,
        134,
        151,
        193,
        131,
        223,
        150
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "notAdmin",
      "msg": "Only the configured admin may do this"
    },
    {
      "code": 6001,
      "name": "baseUriTooLong",
      "msg": "Metadata base URI is too long"
    },
    {
      "code": 6002,
      "name": "tooManyValidators",
      "msg": "Too many validators"
    },
    {
      "code": 6003,
      "name": "starterAlreadyClaimed",
      "msg": "This starter card was already claimed"
    },
    {
      "code": 6004,
      "name": "invalidStarterSlot",
      "msg": "Invalid starter slot"
    },
    {
      "code": 6005,
      "name": "invalidLoadout",
      "msg": "Loadout must contain exactly three distinct owned cards"
    },
    {
      "code": 6006,
      "name": "cardNotOwned",
      "msg": "A loadout card is not owned by the player"
    },
    {
      "code": 6007,
      "name": "invalidWindow",
      "msg": "Price window length is out of range"
    },
    {
      "code": 6008,
      "name": "invalidStake",
      "msg": "Stake is out of range"
    },
    {
      "code": 6009,
      "name": "validatorNotAllowed",
      "msg": "Validator is not allowed"
    },
    {
      "code": 6010,
      "name": "invalidSessionKey",
      "msg": "Session key must be distinct from both players and the other session key"
    },
    {
      "code": 6011,
      "name": "invalidMatchState",
      "msg": "Match is not in the required state"
    },
    {
      "code": 6012,
      "name": "notInvited",
      "msg": "This match is reserved for another player"
    },
    {
      "code": 6013,
      "name": "cannotJoinOwnMatch",
      "msg": "A player cannot join their own match"
    },
    {
      "code": 6014,
      "name": "notAPlayer",
      "msg": "Signer is not a player or session key of this match"
    },
    {
      "code": 6015,
      "name": "wrongRound",
      "msg": "Wrong round"
    },
    {
      "code": 6016,
      "name": "wrongPhase",
      "msg": "Wrong phase for this action"
    },
    {
      "code": 6017,
      "name": "deadlinePassed",
      "msg": "The deadline for this action has passed"
    },
    {
      "code": 6018,
      "name": "alreadyCommitted",
      "msg": "Move already committed"
    },
    {
      "code": 6019,
      "name": "alreadyResolved",
      "msg": "Move already revealed or forfeited"
    },
    {
      "code": 6020,
      "name": "commitmentMismatch",
      "msg": "Reveal does not match the commitment"
    },
    {
      "code": 6021,
      "name": "invalidCard",
      "msg": "Card already played or out of range"
    },
    {
      "code": 6022,
      "name": "invalidDirection",
      "msg": "Invalid direction"
    },
    {
      "code": 6023,
      "name": "nothingToAdvance",
      "msg": "Nothing to advance yet"
    },
    {
      "code": 6024,
      "name": "seedPending",
      "msg": "Randomness request is still pending"
    },
    {
      "code": 6025,
      "name": "staleRandomness",
      "msg": "Randomness does not answer the pending request"
    },
    {
      "code": 6026,
      "name": "invalidOracleQueue",
      "msg": "Invalid oracle queue"
    },
    {
      "code": 6027,
      "name": "invalidPriceFeeds",
      "msg": "Expected the six price feed accounts in order"
    },
    {
      "code": 6028,
      "name": "alreadySettled",
      "msg": "Match has already been settled"
    },
    {
      "code": 6029,
      "name": "notWinner",
      "msg": "Only the winner can claim the reward"
    },
    {
      "code": 6030,
      "name": "rewardAlreadyClaimed",
      "msg": "Reward already claimed"
    },
    {
      "code": 6031,
      "name": "accountMismatch",
      "msg": "Account does not match the match record"
    },
    {
      "code": 6032,
      "name": "matchChanged",
      "msg": "The match was re-created with different terms"
    },
    {
      "code": 6033,
      "name": "rewardNotEligible",
      "msg": "Only a decisive match in which both players revealed a move earns a reward"
    },
    {
      "code": 6034,
      "name": "mathOverflow",
      "msg": "Arithmetic overflow"
    }
  ],
  "types": [
    {
      "name": "card",
      "docs": [
        "Onchain identity of one card NFT. The Token-2022 mint holds the metadata; this PDA binds",
        "the mint to a template the program can trust."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "asset",
            "type": "u8"
          },
          {
            "name": "rarity",
            "type": "u8"
          },
          {
            "name": "serial",
            "type": "u64"
          },
          {
            "name": "origin",
            "docs": [
              "0 = starter pack, 1 = match reward."
            ],
            "type": "u8"
          },
          {
            "name": "mintedBy",
            "type": "pubkey"
          },
          {
            "name": "mintedAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "cardMinted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "asset",
            "type": "u8"
          },
          {
            "name": "rarity",
            "type": "u8"
          },
          {
            "name": "serial",
            "type": "u64"
          },
          {
            "name": "origin",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "cardSnapshot",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "asset",
            "type": "u8"
          },
          {
            "name": "rarity",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "config",
      "docs": [
        "Global settings, one per program."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "metadataBaseUri",
            "docs": [
              "Base for card metadata JSON, e.g. `https://marketclash.example/cards`."
            ],
            "type": "string"
          },
          {
            "name": "allowedValidators",
            "docs": [
              "ER validators a match may be delegated to. Default (zero) entries are unused."
            ],
            "type": {
              "array": [
                "pubkey",
                4
              ]
            }
          },
          {
            "name": "cardsMinted",
            "type": "u64"
          },
          {
            "name": "matchesCreated",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "createMatchArgs",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "nonce",
            "type": "u64"
          },
          {
            "name": "windowSecs",
            "type": "u16"
          },
          {
            "name": "stakeLamports",
            "type": "u64"
          },
          {
            "name": "invited",
            "docs": [
              "Default pubkey for an open match; otherwise the only wallet that may join."
            ],
            "type": "pubkey"
          },
          {
            "name": "validator",
            "type": "pubkey"
          },
          {
            "name": "sessionKey",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "match",
      "docs": [
        "One 1v1 match. Delegated to an ER from join until it finishes, so it stays well under",
        "the 10 KiB commit limit."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "nonce",
            "type": "u64"
          },
          {
            "name": "matchId",
            "docs": [
              "Program-wide serial assigned at creation. A joiner names it, so a match cancelled and",
              "re-created under the same address with new terms cannot be joined by mistake."
            ],
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "matchStatus"
              }
            }
          },
          {
            "name": "validator",
            "type": "pubkey"
          },
          {
            "name": "invited",
            "docs": [
              "Only this wallet may join; default = open to anyone."
            ],
            "type": "pubkey"
          },
          {
            "name": "stakeLamports",
            "type": "u64"
          },
          {
            "name": "windowSecs",
            "type": "u16"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "players",
            "type": {
              "array": [
                "pubkey",
                2
              ]
            }
          },
          {
            "name": "sessionKeys",
            "docs": [
              "Per-match hot keys that may act for each seat on the ER."
            ],
            "type": {
              "array": [
                "pubkey",
                2
              ]
            }
          },
          {
            "name": "loadouts",
            "type": {
              "array": [
                {
                  "array": [
                    {
                      "defined": {
                        "name": "cardSnapshot"
                      }
                    },
                    3
                  ]
                },
                2
              ]
            }
          },
          {
            "name": "seed",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "vrfNonce",
            "type": "u64"
          },
          {
            "name": "vrfRequestedAt",
            "type": "i64"
          },
          {
            "name": "delegatedAt",
            "type": "i64"
          },
          {
            "name": "events",
            "type": {
              "array": [
                "u8",
                3
              ]
            }
          },
          {
            "name": "round",
            "type": "u8"
          },
          {
            "name": "phase",
            "type": {
              "defined": {
                "name": "phase"
              }
            }
          },
          {
            "name": "phaseDeadline",
            "type": "i64"
          },
          {
            "name": "windowEnd",
            "type": "i64"
          },
          {
            "name": "commitments",
            "type": {
              "array": [
                {
                  "array": [
                    "u8",
                    32
                  ]
                },
                2
              ]
            }
          },
          {
            "name": "committed",
            "type": {
              "array": [
                "bool",
                2
              ]
            }
          },
          {
            "name": "moves",
            "type": {
              "array": [
                {
                  "array": [
                    {
                      "defined": {
                        "name": "move"
                      }
                    },
                    3
                  ]
                },
                2
              ]
            }
          },
          {
            "name": "startPrices",
            "type": {
              "array": [
                {
                  "array": [
                    "i64",
                    6
                  ]
                },
                3
              ]
            }
          },
          {
            "name": "endPrices",
            "type": {
              "array": [
                {
                  "array": [
                    "i64",
                    6
                  ]
                },
                3
              ]
            }
          },
          {
            "name": "roundPnl",
            "type": {
              "array": [
                {
                  "array": [
                    "i64",
                    3
                  ]
                },
                2
              ]
            }
          },
          {
            "name": "totals",
            "type": {
              "array": [
                "i64",
                2
              ]
            }
          },
          {
            "name": "roundWins",
            "type": {
              "array": [
                "u8",
                2
              ]
            }
          },
          {
            "name": "cardsUsed",
            "docs": [
              "Bit `n` set once loadout card `n` has been played."
            ],
            "type": {
              "array": [
                "u8",
                2
              ]
            }
          },
          {
            "name": "winner",
            "type": "u8"
          },
          {
            "name": "finishedAt",
            "type": "i64"
          },
          {
            "name": "settled",
            "type": "bool"
          },
          {
            "name": "rewardClaimed",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "matchCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "matchAccount",
            "type": "pubkey"
          },
          {
            "name": "matchId",
            "type": "u64"
          },
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "invited",
            "type": "pubkey"
          },
          {
            "name": "stakeLamports",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "matchJoined",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "matchAccount",
            "type": "pubkey"
          },
          {
            "name": "opponent",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "matchSettled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "matchAccount",
            "type": "pubkey"
          },
          {
            "name": "winner",
            "type": "u8"
          },
          {
            "name": "totals",
            "type": {
              "array": [
                "i64",
                2
              ]
            }
          },
          {
            "name": "potLamports",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "matchStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "open"
          },
          {
            "name": "ready"
          },
          {
            "name": "awaitingSeed"
          },
          {
            "name": "active"
          },
          {
            "name": "finished"
          },
          {
            "name": "voided"
          }
        ]
      }
    },
    {
      "name": "move",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "card",
            "type": "u8"
          },
          {
            "name": "direction",
            "type": "u8"
          },
          {
            "name": "state",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "phase",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "commit"
          },
          {
            "name": "window"
          },
          {
            "name": "reveal"
          },
          {
            "name": "done"
          }
        ]
      }
    },
    {
      "name": "profile",
      "docs": [
        "Per-wallet profile: rating, record and starter-pack claims."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "rating",
            "type": "u32"
          },
          {
            "name": "wins",
            "type": "u32"
          },
          {
            "name": "losses",
            "type": "u32"
          },
          {
            "name": "draws",
            "type": "u32"
          },
          {
            "name": "matchesPlayed",
            "type": "u32"
          },
          {
            "name": "cardsMinted",
            "type": "u32"
          },
          {
            "name": "starterClaimed",
            "docs": [
              "Bit `n` set once starter slot `n` has been claimed."
            ],
            "type": "u8"
          },
          {
            "name": "totalPnlCents",
            "docs": [
              "Sum of match PnL across settled matches, in cents."
            ],
            "type": "i64"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    }
  ]
};
