import Foundation
import ExpoModulesCore
import StoreKit

private let products = ["com.recipereborn.app.premium.monthly", "com.recipereborn.app.premium.yearly"]
private enum StoreFailure: Error { case invalid, unavailable }

private func verifiedEnvironment(_ result: VerificationResult<StoreKit.AppTransaction>) throws -> String {
  guard case .verified(let app) = result, app.bundleID == Bundle.main.bundleIdentifier else {
    throw StoreFailure.invalid
  }
  if app.environment == .production { return "Production" }
  if app.environment == .sandbox { return "Sandbox" }
  throw StoreFailure.unavailable
}

public class RecipeStoreModule: Module {
  private var listener: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("RecipeStore")
    Events("onTransaction")
    OnStartObserving {
      self.listener?.cancel()
      self.listener = Task { [weak self] in
        for await item in StoreKit.Transaction.updates {
          if Task.isCancelled { break }
          if case .verified(let tx) = item, products.contains(tx.productID) {
            self?.sendEvent("onTransaction", ["signed": item.jwsRepresentation, "id": String(tx.id)])
          }
        }
      }
    }
    OnStopObserving { self.listener?.cancel() }
    OnDestroy { self.listener?.cancel() }

    AsyncFunction("environment") { () async throws -> String in
      let result = try await StoreKit.AppTransaction.shared
      return try verifiedEnvironment(result)
    }

    // Only invoked by the user's explicit verification button. May show an Apple sign-in sheet.
    AsyncFunction("refreshEnvironment") { () async throws -> String in
      let result = try await StoreKit.AppTransaction.refresh()
      return try verifiedEnvironment(result)
    }

    AsyncFunction("plans") { () async throws -> [[String: Any]] in
      var result: [[String: Any]] = []
      for product in try await Product.products(for: products) {
        guard let sub = product.subscription else { continue }
        var trial = false
        if let intro = sub.introductoryOffer, intro.paymentMode == .freeTrial,
           intro.periodCount == 1,
           ((intro.period.unit == .week && intro.period.value == 1) ||
            (intro.period.unit == .day && intro.period.value == 7)) {
          trial = await sub.isEligibleForIntroOffer
        }
        result.append(["id": product.id, "price": product.displayPrice, "trial": trial])
      }
      return result
    }

    AsyncFunction("buy") { (id: String, account: String) async throws -> [String: String] in
      guard products.contains(id), let token = UUID(uuidString: account),
            let product = try await Product.products(for: [id]).first else { throw StoreFailure.unavailable }
      switch try await product.purchase(options: [.appAccountToken(token)]) {
      case .success(let item):
        guard case .verified(let tx) = item else { throw StoreFailure.invalid }
        return ["signed": item.jwsRepresentation, "id": String(tx.id)]
      case .pending: return ["state": "pending"]
      case .userCancelled: return ["state": "cancelled"]
      @unknown default: throw StoreFailure.unavailable
      }
    }

    AsyncFunction("transactions") { (restore: Bool) async throws -> [[String: String]] in
      if restore { try await AppStore.sync() }
      var result: [UInt64: [String: String]] = [:]
      func accept(_ item: VerificationResult<StoreKit.Transaction>) {
        if case .verified(let tx) = item, products.contains(tx.productID) {
          result[tx.id] = ["signed": item.jwsRepresentation, "id": String(tx.id)]
        }
      }
      for await item in StoreKit.Transaction.unfinished { accept(item) }
      for await item in StoreKit.Transaction.currentEntitlements { accept(item) }
      return Array(result.values)
    }

    AsyncFunction("finish") { (id: String) async in
      for await item in StoreKit.Transaction.unfinished {
        if case .verified(let tx) = item, products.contains(tx.productID), String(tx.id) == id {
          await tx.finish()
          break
        }
      }
    }
  }
}
