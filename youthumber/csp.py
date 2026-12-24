"""What the app's page may load. `vite.config.js` reads the policy from here, so the
browser tests run under the same one: keep it a single plain string."""

CSP = """
default-src 'self';
img-src 'self' data: blob:;
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
font-src 'self' data: https://fonts.gstatic.com;
script-src 'self' 'wasm-unsafe-eval';
connect-src 'self' data: blob: https://huggingface.co https://*.huggingface.co https://github.com https://*.githubusercontent.com;
media-src 'self' data: blob:;
worker-src 'self' blob:;
frame-ancestors 'none';
base-uri 'self';
form-action 'self'
"""


def policy(desktop: bool) -> str:
    """The header's value. 'unsafe-eval' is required by pywebview: window.evaluate_js
    wraps the script in eval() by design, and its DOM element API is built on that.
    Without it the packaged app's bridge dies with a CSP EvalError. Only the desktop
    server's policy relaxes it, and script *loading* stays same-origin."""
    line = " ".join(CSP.split())
    if desktop:
        line = line.replace("script-src 'self'", "script-src 'self' 'unsafe-eval'")
    return line
