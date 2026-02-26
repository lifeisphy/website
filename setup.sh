#!/bin/bash
if [ ! -f "secret.js" ]; then
    echo "module.exports = { secret_key: \"$(openssl rand -hex 32)\" }; " >> secret.js
fi
# if the following directories do not exist, create them
for dir in "public/audios" "public/pics" "public/comments" "public/md"; do
    if [ ! -d "$dir" ]; then
        mkdir -p "$dir"
    fi
done
echo "# Hello world" > public/md/index.md