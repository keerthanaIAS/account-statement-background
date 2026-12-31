
import ExpoModulesCore
import UIKit
import Foundation
import UserNotifications

public class StatementWorkerModule: Module {

    private var timer: Timer?
    private let defaults = UserDefaults.standard

    private let statusKey = "statement_status"
    private let accountNameKey = "statement_account_name"
    private let accountNumberKey = "statement_account_number"
    private let scheduledAtKey = "statement_scheduled_at"
    private let dueAtKey = "statement_due_at"
    private let completedAtKey = "statement_completed_at"
    private let pdfPathKey = "statement_pdf_path"
    private let errorKey = "statement_error"
    private let retryKey = "statement_simulate_retry"
    private let permanentFailureKey = "statement_simulate_permanent_failure"
    private let attemptsKey = "statement_attempts"
    private let delayKey = "statement_delay_minutes"

    private let notificationID = "account_statement_notification"

    public func definition() -> ModuleDefinition {
        Name("StatementWorker")

        AsyncFunction("scheduleStatement") {
            (
                accountName: String?,
                accountNumber: String?,
                simulateRetry: Bool?,
                simulatePermanentFailure: Bool?,
                delayMinutes: Double?
            ) -> String in

            self.timer?.invalidate()
            self.timer = nil

            let delay = max(delayMinutes ?? 5, 0.1)

            self.defaults.set(accountName ?? "Shiv", forKey: self.accountNameKey)
            self.defaults.set(accountNumber ?? "1234567890", forKey: self.accountNumberKey)
            self.defaults.set(simulateRetry ?? false, forKey: self.retryKey)
            self.defaults.set(simulatePermanentFailure ?? false, forKey: self.permanentFailureKey)
            self.defaults.set(delay, forKey: self.delayKey)

            let now = Date()
            let dueDate = now.addingTimeInterval(delay * 60)

            self.defaults.set("SCHEDULED", forKey: self.statusKey)
            self.defaults.set(now.timeIntervalSince1970, forKey: self.scheduledAtKey)
            self.defaults.set(dueDate.timeIntervalSince1970, forKey: self.dueAtKey)
            self.defaults.set(0, forKey: self.attemptsKey)

            self.defaults.removeObject(forKey: self.completedAtKey)
            self.defaults.removeObject(forKey: self.pdfPathKey)
            self.defaults.removeObject(forKey: self.errorKey)

            self.scheduleDueNotification(after: delay * 60)
            self.startTimer()

            return "Statement scheduled for \(Int(delay)) minutes"
        }

        AsyncFunction("getStatementStatus") {
            () -> [String: Any] in

            let status = self.defaults.string(forKey: self.statusKey) ?? "NOT_SCHEDULED"

            return [
                "status": status,
                "workState": status,
                "workId": "ios_statement_job",
                "runAttemptCount": self.defaults.integer(forKey: self.attemptsKey),
                "pdfPath": self.defaults.string(forKey: self.pdfPathKey) ?? "",
                "scheduledAt": self.dateString(forKey: self.scheduledAtKey) ?? "",
                "completedAt": self.dateString(forKey: self.completedAtKey) ?? "",
                "error": self.defaults.string(forKey: self.errorKey) ?? ""
            ]
        }

        AsyncFunction("rescheduleStatement") {
            () -> String in

            guard self.defaults.string(forKey: self.statusKey) == "FAILED" else {
                return "Statement is not in failed state"
            }

            let delay = max(self.defaults.double(forKey: self.delayKey), 0.1)

            let now = Date()
            let dueDate = now.addingTimeInterval(delay * 60)

            self.defaults.set("SCHEDULED", forKey: self.statusKey)
            self.defaults.set(now.timeIntervalSince1970, forKey: self.scheduledAtKey)
            self.defaults.set(dueDate.timeIntervalSince1970, forKey: self.dueAtKey)
            self.defaults.set(0, forKey: self.attemptsKey)

            self.defaults.removeObject(forKey: self.errorKey)
            self.defaults.removeObject(forKey: self.completedAtKey)
            self.defaults.removeObject(forKey: self.pdfPathKey)

            self.scheduleDueNotification(after: delay * 60)
            self.startTimer()

            return "Statement rescheduled"
        }

        AsyncFunction("cancelStatement") {
            () -> Bool in

            self.timer?.invalidate()
            self.timer = nil

            UNUserNotificationCenter.current()
                .removePendingNotificationRequests(
                    withIdentifiers: [self.notificationID]
                )

            self.defaults.set("CANCELLED", forKey: self.statusKey)
            self.defaults.removeObject(forKey: self.dueAtKey)

            return true
        }

        AsyncFunction("openStatement") {
            () -> Bool in

            guard let path = self.defaults.string(forKey: self.pdfPathKey),
                  FileManager.default.fileExists(atPath: path) else {
                return false
            }

            let url = URL(fileURLWithPath: path)

            DispatchQueue.main.async {
                let activityController = UIActivityViewController(
                    activityItems: [url],
                    applicationActivities: nil
                )

                guard let rootViewController = self.getRootViewController() else {
                    return
                }

                var topController = rootViewController

                while let presented = topController.presentedViewController {
                    topController = presented
                }

                if let popover = activityController.popoverPresentationController {
                    popover.sourceView = topController.view
                    popover.sourceRect = CGRect(
                        x: topController.view.bounds.midX,
                        y: topController.view.bounds.midY,
                        width: 0,
                        height: 0
                    )
                }

                topController.present(activityController, animated: true)
            }

            return true
        }

        OnAppEntersForeground {
            self.checkStatement()
        }
    }

    // MARK: Timer

    private func startTimer() {
        DispatchQueue.main.async {
            self.timer?.invalidate()

            self.timer = Timer.scheduledTimer(
                withTimeInterval: 1.0,
                repeats: true
            ) { [weak self] _ in
                self?.checkStatement()
            }

            self.checkStatement()
        }
    }

    private func checkStatement() {
        let status = defaults.string(forKey: statusKey) ?? ""

        guard status == "SCHEDULED" || status == "RETRY" else {
            return
        }

        let dueTime = defaults.double(forKey: dueAtKey)

        guard Date().timeIntervalSince1970 >= dueTime else {
            return
        }

        timer?.invalidate()
        timer = nil

        generateStatement()
    }

    // MARK: Statement generation

    private func generateStatement() {
        let simulateRetry = defaults.bool(forKey: retryKey)
        let simulatePermanentFailure = defaults.bool(forKey: permanentFailureKey)

        var attempts = defaults.integer(forKey: attemptsKey)
        attempts += 1

        defaults.set(attempts, forKey: attemptsKey)
        defaults.set("RUNNING", forKey: statusKey)

        if simulatePermanentFailure {
            failStatement("Simulated permanent failure")
            return
        }

        if simulateRetry && attempts <= 2 {
            defaults.set("RETRY", forKey: statusKey)
            defaults.set("Temporary failure. Retrying...", forKey: errorKey)

            let retryDate = Date().addingTimeInterval(3)

            defaults.set(
                retryDate.timeIntervalSince1970,
                forKey: dueAtKey
            )

            scheduleDueNotification(after: 3)
            startTimer()
            return
        }

        do {
            let pdfURL = try createStatementPDF()

            defaults.set(pdfURL.path, forKey: pdfPathKey)
            defaults.set("COMPLETED", forKey: statusKey)
            defaults.set(Date().timeIntervalSince1970, forKey: completedAtKey)
            defaults.removeObject(forKey: errorKey)

            sendNotification(
                title: "Account Statement Ready",
                body: "Your account statement PDF has been generated."
            )

        } catch {
            failStatement(error.localizedDescription)
        }
    }

    private func failStatement(_ message: String) {
        defaults.set("FAILED", forKey: statusKey)
        defaults.set(message, forKey: errorKey)
        defaults.set(Date().timeIntervalSince1970, forKey: completedAtKey)

        sendNotification(
            title: "Account Statement Failed",
            body: message
        )
    }

    // MARK: PDF generation

    private func createStatementPDF() throws -> URL {
        let accountName = defaults.string(forKey: accountNameKey) ?? "Shiv"
        let accountNumber = defaults.string(forKey: accountNumberKey) ?? "1234567890"

        let documentsDirectory = FileManager.default.urls(
            for: .documentDirectory,
            in: .userDomainMask
        ).first!

        let fileURL = documentsDirectory.appendingPathComponent(
            "AccountStatement_\(Int(Date().timeIntervalSince1970)).pdf"
        )

        let pageRect = CGRect(
            x: 0,
            y: 0,
            width: 595,
            height: 842
        )

        let renderer = UIGraphicsPDFRenderer(bounds: pageRect)

        try renderer.writePDF(to: fileURL) { context in
            context.beginPage()

            let title = "ACCOUNT STATEMENT"

            title.draw(
                at: CGPoint(x: 50, y: 50),
                withAttributes: [
                    .font: UIFont.boldSystemFont(ofSize: 24)
                ]
            )

            let accountText = """
            Account Holder: \(accountName)
            Account Number: \(accountNumber)

            Statement Generated: \(Date())

            ----------------------------------------

            Date          Description          Amount
            01-12-2026    Deposit              5000.00
            05-12-2026    Withdrawal           1200.00
            10-12-2026    Deposit              2500.00

            ----------------------------------------

            Available Balance: 6300.00

            This is a demo account statement.
            """

            accountText.draw(
                in: CGRect(
                    x: 50,
                    y: 110,
                    width: 495,
                    height: 600
                ),
                withAttributes: [
                    .font: UIFont.systemFont(ofSize: 14)
                ]
            )
        }

        return fileURL
    }

    // MARK: Notifications

    private func scheduleDueNotification(after seconds: TimeInterval) {
        let center = UNUserNotificationCenter.current()

        center.requestAuthorization(
            options: [.alert, .sound, .badge]
        ) { granted, error in

            if let error = error {
                print("Notification permission error: \(error.localizedDescription)")
            }

            guard granted else {
                print("Notification permission denied")
                return
            }

            let content = UNMutableNotificationContent()
            content.title = "Account Statement Due"
            content.body = "Your statement is due. Open the app to generate your PDF."
            content.sound = .default

            let trigger = UNTimeIntervalNotificationTrigger(
                timeInterval: max(seconds, 1),
                repeats: false
            )

            let request = UNNotificationRequest(
                identifier: self.notificationID,
                content: content,
                trigger: trigger
            )

            center.add(request) { error in
                if let error = error {
                    print("Notification scheduling error: \(error.localizedDescription)")
                }
            }
        }
    }

    private func sendNotification(title: String, body: String) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default

        let request = UNNotificationRequest(
            identifier: UUID().uuidString,
            content: content,
            trigger: nil
        )

        UNUserNotificationCenter.current().add(request) { error in
            if let error = error {
                print("Notification error: \(error.localizedDescription)")
            }
        }
    }

    // MARK: UI

    private func getRootViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }

        let keyWindow = scenes
            .flatMap { $0.windows }
            .first { $0.isKeyWindow }

        return keyWindow?.rootViewController
    }

    // MARK: Date

    
private func dateString(forKey key: String) -> String? {
    let timestamp = defaults.double(forKey: key)

    guard timestamp > 0 else {
        return nil
    }

    return String(Int(timestamp * 1000))
}
}
