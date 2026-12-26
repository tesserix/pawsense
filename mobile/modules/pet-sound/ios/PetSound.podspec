Pod::Spec.new do |s|
  s.name = 'PetSound'
  s.version = '0.1.0'
  s.summary = 'Local PawSense sound event classification'
  s.homepage = 'https://github.com/tesserix/pawsense'
  s.author = 'Tesserix'
  s.license = { :type => 'Proprietary' }
  s.source = { :git => 'https://github.com/tesserix/pawsense.git' }
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'SoundAnalysis', 'CoreMedia'
  s.source_files = '**/*.swift'
end
