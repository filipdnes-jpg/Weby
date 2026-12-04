#!/bin/bash
# Zostaví nepodpísanú PripadEva.ipa (SideStore si ju podpíše sám).
# Spúšťa sa na macOS (GitHub Actions), potrebuje Xcode.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
OUT="$HERE/build"
APP="$OUT/Payload/PripadEva.app"

rm -rf "$OUT"
mkdir -p "$APP"

SDK="$(xcrun --sdk iphoneos --show-sdk-path)"
echo "SDK: $SDK"

# 1) Kód
xcrun -sdk iphoneos swiftc \
  -target arm64-apple-ios15.0 \
  -sdk "$SDK" \
  -parse-as-library -O \
  "$HERE/App.swift" \
  -o "$APP/PripadEva"

# 2) Ikona + farba spúšťacej obrazovky
xcrun actool "$HERE/Assets.xcassets" \
  --compile "$APP" \
  --platform iphoneos \
  --minimum-deployment-target 15.0 \
  --target-device iphone \
  --app-icon AppIcon \
  --output-partial-info-plist "$OUT/partial.plist" \
  --output-format human-readable-text

# 3) Info.plist (+ údaje o ikone z actool)
cp "$HERE/Info.plist" "$APP/Info.plist"
/usr/libexec/PlistBuddy -c "Merge $OUT/partial.plist" "$APP/Info.plist"
BUILD_NO="${GITHUB_RUN_NUMBER:-1}"
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion $BUILD_NO" "$APP/Info.plist"
plutil -convert binary1 "$APP/Info.plist"
printf 'APPL????' > "$APP/PkgInfo"

# 4) Samotná hra
mkdir -p "$APP/web"
cp -R "$ROOT/pripad-eva/." "$APP/web/"

# 5) Ad-hoc podpis (SideStore ho prepíše svojím)
codesign --force --sign - --timestamp=none "$APP"

# 6) IPA
cd "$OUT"
zip -qry PripadEva.ipa Payload
ls -lh PripadEva.ipa
