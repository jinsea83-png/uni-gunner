#!/bin/sh
# Rebuild index.html from src/ parts.
#  1) src/style.css  ->  <style> block inside src/head.html
#  2) head.html + body.html + game1..3.js  ->  index.html (byte-stable assembly)
set -e
cd "$(dirname "$0")"
python3 - <<'PY'
import re
head = open('src/head.html', encoding='utf-8').read()
css = open('src/style.css', encoding='utf-8').read()
new = re.sub(r'<style>.*?</style>', lambda m: '<style>\n' + css + '</style>', head, count=1, flags=re.S)
open('src/head.html', 'w', encoding='utf-8').write(new)
PY
out=index.html.tmp
{
  cat src/head.html src/body.html
  cat src/i18n-dict.js
  printf '\n'
  cat src/i18n.js
  printf '\n'
  cat src/account.js
  printf '\n'
  cat src/game1.js
  printf '\n'
  cat src/game2.js
  printf '\n'
  cat src/game3.js
  printf '\n</script>\n</body>\n</html>\n'
} > "$out"
mv "$out" index.html
echo "index.html rebuilt from src/"
