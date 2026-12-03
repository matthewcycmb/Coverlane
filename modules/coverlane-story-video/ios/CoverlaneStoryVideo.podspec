Pod::Spec.new do |s|
  s.name = 'CoverlaneStoryVideo'
  s.version = '1.0.0'
  s.summary = 'Upright, bounded story video exports for Coverlane'
  s.description = s.summary
  s.license = { :type => 'MIT' }
  s.author = 'Coverlane'
  s.homepage = 'https://coverlane.app'
  s.platforms = { :ios => '16.0' }
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,mm,swift}'
  s.swift_version = '5.9'
end
