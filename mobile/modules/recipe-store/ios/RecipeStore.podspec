Pod::Spec.new do |s|
  s.name = 'RecipeStore'
  s.version = '1.0.0'
  s.summary = 'Recipe Reborn StoreKit subscriptions'
  s.homepage = 'https://recipereborn.com'
  s.license = 'Proprietary'
  s.author = 'Recipe Reborn'
  s.platforms = { :ios => '16.4' }
  s.source = { :git => 'https://github.com/Bharv1122/recipe-reborn.git' }
  s.static_framework = true
  s.swift_version = '5.9'
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'StoreKit'
  s.source_files = '**/*.swift'
end
