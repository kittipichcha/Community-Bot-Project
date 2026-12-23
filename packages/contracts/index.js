'use strict';

const validate = require('./codegen/validate.mjs');
const { generateArtifacts } = require('./codegen/generate.mjs');

module.exports = {
  ...validate,
  generateArtifacts,
};
