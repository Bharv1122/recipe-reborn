"""Create a standalone UI-test runner; never rebuild or change either app."""
from pathlib import Path
import plistlib

root = Path(__file__).parent
project = root / 'Interaction.xcodeproj'
project.mkdir(exist_ok=True)
objects = {}
def add(n, isa, **fields):
    key = f'{n:024X}'
    objects[key] = dict(isa=isa, **fields)
    return key
source = add(1, 'PBXFileReference', lastKnownFileType='sourcecode.swift', path='InteractionTests.swift', sourceTree='<group>')
product = add(2, 'PBXFileReference', explicitFileType='wrapper.cfbundle', path='InteractionTests.xctest', sourceTree='BUILT_PRODUCTS_DIR')
file = add(3, 'PBXBuildFile', fileRef=source)
phase = add(4, 'PBXSourcesBuildPhase', buildActionMask=2147483647, files=[file], runOnlyForDeploymentPostprocessing=0)
products = add(5, 'PBXGroup', children=[product], name='Products', sourceTree='<group>')
group = add(6, 'PBXGroup', children=[source, products], sourceTree='<group>')
settings = dict(SDKROOT='iphoneos', IPHONEOS_DEPLOYMENT_TARGET='16.0', SWIFT_VERSION='5.0', GENERATE_INFOPLIST_FILE='YES', PRODUCT_BUNDLE_IDENTIFIER='com.beth.iosinteractiontests', PRODUCT_NAME='$(TARGET_NAME)', TARGETED_DEVICE_FAMILY='1', CODE_SIGNING_ALLOWED='NO', ENABLE_USER_SCRIPT_SANDBOXING='YES')
config = add(7, 'XCBuildConfiguration', buildSettings=settings, name='Debug')
configs = add(8, 'XCConfigurationList', buildConfigurations=[config], defaultConfigurationIsVisible=0, defaultConfigurationName='Debug')
target = add(9, 'PBXNativeTarget', buildConfigurationList=configs, buildPhases=[phase], buildRules=[], dependencies=[], name='InteractionTests', productName='InteractionTests', productReference=product, productType='com.apple.product-type.bundle.ui-testing')
pc = add(10, 'XCBuildConfiguration', buildSettings={}, name='Debug')
pcl = add(11, 'XCConfigurationList', buildConfigurations=[pc], defaultConfigurationIsVisible=0, defaultConfigurationName='Debug')
pr = add(12, 'PBXProject', attributes={'LastUpgradeCheck':'2600'}, buildConfigurationList=pcl, compatibilityVersion='Xcode 14.0', developmentRegion='en', knownRegions=['en','Base'], mainGroup=group, productRefGroup=products, projectDirPath='', projectRoot='', targets=[target])
(project/'project.pbxproj').write_bytes(plistlib.dumps(dict(archiveVersion='1', classes={}, objectVersion='56', objects=objects, rootObject=pr)))
scheme = project/'xcshareddata/xcschemes'
scheme.mkdir(parents=True, exist_ok=True)
ref=f'<BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="{target}" BuildableName="InteractionTests.xctest" BlueprintName="InteractionTests" ReferencedContainer="container:Interaction.xcodeproj"/>'
(scheme/'Interaction.xcscheme').write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<Scheme LastUpgradeVersion="2600" version="1.3"><BuildAction><BuildActionEntries><BuildActionEntry buildForTesting="YES" buildForRunning="NO" buildForProfiling="NO" buildForArchiving="NO" buildForAnalyzing="YES">{ref}</BuildActionEntry></BuildActionEntries></BuildAction><TestAction buildConfiguration="Debug" shouldUseLaunchSchemeArgsEnv="YES"><Testables><TestableReference skipped="NO">{ref}</TestableReference></Testables></TestAction></Scheme>''')
