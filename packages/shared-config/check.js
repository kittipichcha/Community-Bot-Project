const { validate, ConfigurationError } = require('./index');
try { validate(process.env); console.log('Configuration valid'); } catch (error) { console.error(error instanceof ConfigurationError ? error.message : 'Configuration check failed'); process.exit(1); }
