#!/usr/bin/env node
// build.sh calls this name: node tools/build-vocabulary.js <out.json>. The work is in tools/vocab-build.js.
'use strict';
process.exitCode = require('./vocab-build.js').main(process.argv.slice(2));
