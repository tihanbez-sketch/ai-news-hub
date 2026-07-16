// Mirrors system/examples/sillytavern/reset.js (fs.rm), but only removes
// installed dependencies and generated data — app/ holds this project's own
// source code, so it must never be deleted.
module.exports = {
  run: [{
    method: "fs.rm",
    params: {
      path: "app/node_modules"
    }
  }, {
    method: "fs.rm",
    params: {
      path: "app/public/data/enhanced.json"
    }
  }]
}
