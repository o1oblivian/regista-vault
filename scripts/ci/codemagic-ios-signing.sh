#!/bin/bash
# Apply the installed App Store profile to the Regista app target only.
# xcode-project use-profiles also rewrites CocoaPods projects and exits 1 on this app.
set -euo pipefail

BUNDLE_ID="com.regista.vault"
PROJECT="${CM_BUILD_DIR}/ios/Regista.xcodeproj"
PROFILE_FILE=""

shopt -s nullglob
for dir in \
  "${HOME}/Library/MobileDevice/Provisioning Profiles" \
  "${HOME}/Library/Developer/Xcode/UserData/Provisioning Profiles"
do
  [ -d "${dir}" ] || continue
  for candidate in "${dir}"/*.mobileprovision "${dir}"/*.provisionprofile; do
    [ -f "${candidate}" ] || continue
    security cms -D -i "${candidate}" > /tmp/regista-profile.plist
    app_id="$(/usr/libexec/PlistBuddy -c 'Print :Entitlements:application-identifier' /tmp/regista-profile.plist 2>/dev/null || true)"
    echo "Found profile ${candidate} for ${app_id}"
    case "${app_id}" in
      *."${BUNDLE_ID}") PROFILE_FILE="${candidate}" ;;
    esac
  done
done

if [ -z "${PROFILE_FILE}" ]; then
  echo "No installed provisioning profile matches ${BUNDLE_ID}."
  exit 1
fi

security cms -D -i "${PROFILE_FILE}" > /tmp/regista-profile.plist
PROFILE_NAME="$(/usr/libexec/PlistBuddy -c 'Print :Name' /tmp/regista-profile.plist)"
TEAM_ID="$(/usr/libexec/PlistBuddy -c 'Print :TeamIdentifier:0' /tmp/regista-profile.plist)"
echo "Signing ${BUNDLE_ID} with ${PROFILE_NAME} (${TEAM_ID})"

ruby - "${PROJECT}" "${TEAM_ID}" "${PROFILE_NAME}" <<'RUBY'
require "xcodeproj"
project_path, team, profile_name = ARGV
project = Xcodeproj::Project.open(project_path)
project.targets.each do |target|
  next unless target.product_type == "com.apple.product-type.application"
  target.build_configurations.each do |config|
    config.build_settings["CODE_SIGN_STYLE"] = "Manual"
    config.build_settings["DEVELOPMENT_TEAM"] = team
    config.build_settings["CODE_SIGN_IDENTITY"] = "Apple Distribution"
    config.build_settings["PROVISIONING_PROFILE_SPECIFIER"] = profile_name
  end
end
project.save
RUBY

EXPORT_PLIST="${HOME}/export_options.plist"
rm -f "${EXPORT_PLIST}"
/usr/libexec/PlistBuddy \
  -c "Add :method string app-store-connect" \
  -c "Add :signingStyle string manual" \
  -c "Add :teamID string ${TEAM_ID}" \
  -c "Add :signingCertificate string Apple Distribution" \
  -c "Add :provisioningProfiles dict" \
  -c "Add :provisioningProfiles:${BUNDLE_ID} string ${PROFILE_NAME}" \
  "${EXPORT_PLIST}" >/dev/null
echo "Wrote ${EXPORT_PLIST}"
