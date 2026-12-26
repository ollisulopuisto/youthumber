# Sourced by the release workflow before scripts/sign_app.py. Turns the Sparkle private key
# from the repository secret into SPARKLE_PUBLIC_KEY, which sign_app.py writes into
# Info.plist, and drops the private key so nothing after it can see it.
if [ -n "${SPARKLE_ED_PRIVATE_KEY:-}" ]; then
  SPARKLE_PUBLIC_KEY="$(printf '%s' "$SPARKLE_ED_PRIVATE_KEY" \
    | python3 "$(dirname "${BASH_SOURCE[0]}")/sparkle_public_key.py")"
  export SPARKLE_PUBLIC_KEY
  echo "Sparkle: updates on, public key $SPARKLE_PUBLIC_KEY"
else
  echo "::warning::No SPARKLE_ED_PRIVATE_KEY secret: this build cannot update itself."
fi
unset SPARKLE_ED_PRIVATE_KEY
