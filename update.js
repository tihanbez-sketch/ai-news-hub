// Mirrors system/examples/sillytavern/update.js.
// One git pull at the root (launcher + app live in the same repo),
// then reinstall dependencies.
module.exports = {
  run: [{
    method: "shell.run",
    params: {
      message: "git pull"
    }
  }, {
    method: "shell.run",
    params: {
      path: "app",
      message: "npm i --no-audit --no-fund --quiet"
    }
  }]
}
