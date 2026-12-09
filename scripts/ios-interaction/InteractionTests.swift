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
    func testRecipeWalkthroughAndSignInEntry() {
        let app = XCUIApplication(bundleIdentifier: "com.recipereborn.app")
        app.launch()
        XCTAssertTrue(app.textFields["Email"].waitForExistence(timeout: 45))
        XCTAssertTrue(app.secureTextFields["Password"].exists)
        XCTAssertFalse(app.buttons["Sign in"].isEnabled)
        tap(app, "Forgot password?")
        XCTAssertTrue(element(app, "Reset your password").waitForExistence(timeout: 15))
        XCTAssertFalse(app.buttons["Email reset link"].isEnabled)
        tap(app, "Back to sign in")
        tap(app, "Try guided practice without signing in")
        XCTAssertTrue(element(app, "Start with a packaged favorite").waitForExistence(timeout: 15))
        XCTAssertEqual(app.switches["Read steps aloud"].value as? String, "0")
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
        tap(app, "Explore estimated nutrition")
        XCTAssertFalse(app.buttons["Finish practice"].isEnabled)
        tap(app, "Check how to compare")
        tap(app, "Finish practice")
        XCTAssertTrue(element(app, "Practice complete").waitForExistence(timeout: 15))
        tap(app, "Done")
        XCTAssertTrue(app.textFields["Email"].waitForExistence(timeout: 15))
        tap(app, "Try guided practice without signing in")
        XCTAssertTrue(element(app, "Start with a packaged favorite").waitForExistence(timeout: 15))
        tap(app, "Skip")
        print("INTERACTION_PASS rr-full-tour-done-replay-and-recovery-entry")
        app.terminate()
    }
}
