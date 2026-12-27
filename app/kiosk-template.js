const fs = require('fs');
const path = require('path');

const TEMPLATE_PATH = path.join(__dirname, '..', 'public', 'kiosk.html');
const ARRAY_MARKER = 'var Ta=[';

let prefix = null;
let suffixHead = null; // everything after the data array, up to "</body>"
let suffixTail = null; // "</body>" and whatever follows it
function safeStringify(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
function buildPoller(version) {
  return `<script>(function(){
  var KNOWN_VERSION=${safeStringify(version)};
  function check(){
    fetch('/api/version',{cache:'no-store'}).then(function(r){return r.json();}).then(function(d){
      if(d&&d.version&&d.version!==KNOWN_VERSION){location.reload();}
    }).catch(function(){});
  }
  setInterval(check,15000);
})();</script>`;
}

function findArrayBounds(content) {
  const start = content.indexOf(ARRAY_MARKER);
  if (start === -1) {
    throw new Error(
      `Could not find the menu data marker ("${ARRAY_MARKER}") in templates/kiosk.html. ` +
      'The UI file may have been changed - re-check templates/kiosk.html.'
    );
  }

  let i = start + ARRAY_MARKER.length - 1; // sitting on the opening "["
  let depth = 0;
  let inStr = false;
  let strCh = null;
  let escape = false;

  for (; i < content.length; i++) {
    const ch = content[i];
    if (inStr) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === strCh) {
        inStr = false;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = true;
      strCh = ch;
      continue;
    }
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) {
        i++; // include the closing bracket
        break;
      }
    }
  }

  const bodyCloseIdx = content.indexOf('</body>', i);
  if (bodyCloseIdx === -1) {
    throw new Error('Could not find a closing </body> tag in templates/kiosk.html.');
  }

  return {
    prefix: content.slice(0, start + ARRAY_MARKER.length - 1), // up to & including "var Ta="
    suffixHead: content.slice(i, bodyCloseIdx), // right after "]" up to "</body>"
    suffixTail: content.slice(bodyCloseIdx), // "</body>" onward, unchanged
  };
}

function init() {
  const content = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const bounds = findArrayBounds(content);
  prefix = bounds.prefix;
  suffixHead = bounds.suffixHead;
  suffixTail = bounds.suffixTail;
  console.log('[kiosk] UI template loaded and menu data slot located successfully.');
}


function render(categories, version) {
  if (prefix === null) init();
  return prefix + safeStringify(categories) + suffixHead + buildPoller(version) + suffixTail;
}

module.exports = { init, render };
