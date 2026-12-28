# Web asset budgets

Measure the individually gzipped JavaScript and CSS files referenced by four statically generated Web routes. Route budgets are checked after the production build in CI. The initial baseline comes from a local Windows build whose exact source revision was not recorded.

The asset check excludes dynamic imports, inline content, images and network overhead. It provides a regression signal for build output and does not replace browser or device measurements. See [performance](../PERFORMANCE.md) for values and limitations.
