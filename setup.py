import os
if not os.path.exists("secret.js"):
    with open("secret.js", "w") as f:
        f.write("module.exports = {secret_key: \"" + os.urandom(32).hex() + "\",};")
