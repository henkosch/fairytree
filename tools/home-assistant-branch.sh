#!/bin/sh
# What Home Assistant needs to offer the app, and nothing else, on a branch of its own: `homeassistant`. It fetches the
# whole repository otherwise, with all pictures and films, and that takes minutes on a small computer.
#
#   sh tools/home-assistant-branch.sh ADDRESS      puts the committed state there; the address of the repository
#
# The workflow `docker` does that when the image of a version is there, so no update is offered before.
set -e
address=$1
version=$(sed -n 's/^version: "\(.*\)"/\1/p' packaging/homeassistant/config.yaml)
here=$(pwd)
there=$(mktemp -d)
trap 'rm -rf "$there"' EXIT
git clone -q --depth 1 --branch homeassistant "$address" "$there" || { git init -q -b homeassistant "$there"; git -C "$there" remote add origin "$address"; }
cd "$there"
git rm -rq --ignore-unmatch .
mkdir -p magic_fairy_tree
git -C "$here" archive HEAD repository.yaml LICENSE packaging/homeassistant | tar x
for part in config.yaml README.md DOCS.md CHANGELOG.md icon.png translations; do mv "packaging/homeassistant/$part" magic_fairy_tree/; done
rm -r packaging
cat > README.md <<'EOF'
# Magic Fairy Tree for Home Assistant

This branch holds only what Home Assistant needs to offer the app. A workflow writes it for every version; everything else is on [`main`](https://github.com/henkosch/fairytree).

[Installation](https://github.com/henkosch/fairytree/blob/main/docs/install.md) · [Magyarul](https://github.com/henkosch/fairytree/blob/main/docs/install.hu.md)
EOF
git add -A
git diff --cached --quiet && { echo 'nothing new'; exit; }
git commit -qm "Magic Fairy Tree $version"
git push -q origin homeassistant
echo "Home Assistant can offer $version"
