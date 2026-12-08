Pod::Spec.new do |s|
  s.name           = 'HardwareKey'
  s.version        = '1.0.0'
  s.summary        = 'The P-256 key of the phone in the Secure Enclave'
  s.description    = 'Creates the key of the phone in the Secure Enclave and signs with it after Face ID, Touch ID or the passcode.'
  s.author         = 'Humetría'
  s.homepage       = 'https://humetria.com.mx'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'SWIFT_COMPILATION_MODE' => 'wholemodule' }
end
