import XCTest

final class InteractionTests: XCTestCase {
    override func setUpWithError() throws { continueAfterFailure = false }
    func element(_ app: XCUIApplication, _ label: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    }
    func tap(_ app: XCUIApplication, _ label: String) {
        let item = element(app, label)
        XCTAssertTrue(item.waitForExistence(timeout: 30), "Missing: \(label)")
        for _ in 0..<4 { if item.isHittable { break }; app.swipeUp() }
        XCTAssertTrue(item.isHittable, "Not hittable: \(label)")
        item.tap()
    }
    func shot(_ app: XCUIApplication, _ name: String) {
        let encoded = app.screenshot().pngRepresentation.base64EncodedString()
        var index = encoded.startIndex
        while index < encoded.endIndex {
            let end = encoded.index(index, offsetBy: 4000, limitedBy: encoded.endIndex) ?? encoded.endIndex
            print("INTERACTION_IMAGE \(name) \(encoded[index..<end])")
            index = end
        }
    }
    func testRecipeWalkthroughAndSignInEntry() {
        let app = XCUIApplication(bundleIdentifier: "com.recipereborn.app")
        app.launch()
        XCTAssertTrue(app.textFields["Email"].waitForExistence(timeout: 45))
        XCTAssertTrue(app.secureTextFields["Password"].exists)
        XCTAssertFalse(app.buttons["Sign in"].isEnabled)
        tap(app, "Forgot password?")
        XCTAssertTrue(element(app, "Reset your password").waitForExistence(timeout: 15))
        XCTAssertFalse(app.buttons["Email reset link"].isEnabled)
        shot(app, "rr-recovery-entry")
        tap(app, "Back to sign in")
        tap(app, "Try guided practice without signing in")
        XCTAssertTrue(element(app, "Start with a packaged favorite").waitForExistence(timeout: 15))
        XCTAssertEqual(app.switches["Read steps aloud"].value as? String, "0")
        shot(app, "rr-tour-start")
        tap(app, "Skip")
        XCTAssertTrue(app.textFields["Email"].waitForExistence(timeout: 15))
        print("INTERACTION_PASS rr-skip-and-default-audio-off")
        tap(app, "Try guided practice without signing in")
        tap(app, "Try the example package")
        XCTAssertFalse(app.buttons["Make a homemade version"].isEnabled)
        tap(app, "I checked the example ingredients")
        tap(app, "Make a homemade version")
        tap(app, "Try lentils instead")
        XCTAssertTrue(app.buttons["Lentils selected"].exists)
        shot(app, "rr-tour-customization")
        tap(app, "Explore estimated nutrition")
        XCTAssertFalse(app.buttons["Finish practice"].isEnabled)
        tap(app, "Check how to compare")
        shot(app, "rr-tour-estimates")
        tap(app, "Finish practice")
        XCTAssertTrue(element(app, "Practice complete").waitForExistence(timeout: 15))
        shot(app, "rr-tour-complete")
        tap(app, "Done")
        XCTAssertTrue(app.textFields["Email"].waitForExistence(timeout: 15))
        tap(app, "Try guided practice without signing in")
        XCTAssertTrue(element(app, "Start with a packaged favorite").waitForExistence(timeout: 15))
        tap(app, "Skip")
        print("INTERACTION_PASS rr-full-tour-done-replay-and-recovery-entry")
        app.terminate()
    }
    func testCheffoSignInEntryAndBack() {
        let app = XCUIApplication(bundleIdentifier: "com.cheffodoggo.app.preview")
        app.launch()
        if !element(app, "Sign in").waitForExistence(timeout: 60) {
            shot(app, "cheffo-first-launch-diagnostic")
            print("CHEFFO_FIRST_TREE " + app.debugDescription)
            app.terminate()
            app.launch()
            print("CHEFFO_RELAUNCH_AFTER_MISSING_SIGN_IN")
        }
        shot(app, "cheffo-before-sign-in")
        print("CHEFFO_TREE " + app.debugDescription)
        tap(app, "Sign in")
        XCTAssertTrue(app.webViews.textFields.firstMatch.waitForExistence(timeout: 45))
        XCTAssertTrue(app.webViews.secureTextFields.firstMatch.exists)
        shot(app, "cheffo-sign-in-entry")
        tap(app, "Go back")
        XCTAssertTrue(element(app, "Free treat").waitForExistence(timeout: 30))
        shot(app, "cheffo-back-from-sign-in")
        print("INTERACTION_PASS cheffo-sign-in-fields-and-native-back")
        app.terminate()
    }
}
