# Shared contract import resolution

Runtime imports between shared contracts use extensionless relative paths. The contracts compile as CommonJS for the API and shared-browser services, where Node resolves these paths to emitted JavaScript. Next can resolve the TypeScript sources during production bundling.

Explicit `.js` imports in these source files previously passed TypeScript checking but failed the Next production build because no matching JavaScript source file existed. API and Web production builds passed in the staged Linux release. API, Web, supervisor and gateway typechecks passed.
