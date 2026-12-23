import Foundation
import Network
import SwiftUI
import WebKit
import UIKit

@main
struct WangerMedTrackApp: App {
    init() {
        let marker = "medtrack.native.installMarker"
        if !UserDefaults.standard.bool(forKey: marker) {
            try? NativeAlarmSessionStore.clear()
            NativeAlarmActionQueue.clear()
            NativeAlarmScheduleStore.clear()
            UserDefaults.standard.set(true, forKey: marker)
        }
    }

    var body: some Scene {
        WindowGroup {
            MedTrackWebView()
                .ignoresSafeArea()
        }
    }
}

struct MedTrackWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let content = WKUserContentController()
        content.add(context.coordinator.bridge, name: "medtrackAlarm")
        content.addUserScript(WKUserScript(
            source: Self.bridgeScript,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))

        let configuration = WKWebViewConfiguration()
        configuration.userContentController = content
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.allowsBackForwardNavigationGestures = true
        context.coordinator.bridge.webView = view
        context.coordinator.webView = view
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        context.coordinator.startNetworkMonitoring()
        view.load(URLRequest(url: URL(string: "https://arazshirafkan.github.io/wanger-medtrack/")!))
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    static let bridgeScript = """
    (() => {
      const pending = new Map();
      let sequence = 0;
      const call = (method, args = {}) => new Promise((resolve, reject) => {
        const id = String(++sequence) + '-' + String(Date.now());
        pending.set(id, { resolve, reject });
        window.webkit.messageHandlers.medtrackAlarm.postMessage({ id, method, args });
      });
      window.__medtrackAlarmResolve = (id, value) => {
        const item = pending.get(id);
        if (!item) return;
        pending.delete(id);
        item.resolve(value);
      };
      window.__medtrackAlarmReject = (id, message) => {
        const item = pending.get(id);
        if (!item) return;
        pending.delete(id);
        item.reject(new Error(message));
      };
      const plugin = {
        getAuthorizationStatus: () => call('getAuthorizationStatus'),
        requestAuthorization: () => call('requestAuthorization'),
        schedule: (args) => call('schedule', args),
        cancel: (args) => call('cancel', args),
        cancelAll: () => call('cancelAll'),
        listScheduled: () => call('listScheduled'),
        setSession: (args) => call('setSession', args),
        clearSession: () => call('clearSession'),
        getSession: () => call('getSession'),
        getPendingActions: () => call('getPendingActions'),
        queuePendingAction: (args) => call('queuePendingAction', args),
        acknowledgePendingAction: (args) => call('acknowledgePendingAction', args),
        authenticate: (args) => call('authenticate', args)
      };
      window.Capacitor = {
        isNativePlatform: () => true,
        getPlatform: () => 'ios',
        Plugins: { MedTrackAlarm: plugin }
      };
    })();
    """
}

final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
    let bridge = MedTrackAlarmBridge()
    weak var webView: WKWebView?
    private let networkMonitor = NWPathMonitor()
    private let networkQueue = DispatchQueue(label: "com.wanger.medtrack.network-monitor")
    private var navigationFailed = false

    func startNetworkMonitoring() {
        networkMonitor.pathUpdateHandler = { [weak self] path in
            guard path.status == .satisfied else { return }
            DispatchQueue.main.async {
                guard let self, self.navigationFailed, let webView = self.webView else { return }
                self.navigationFailed = false
                webView.reload()
            }
        }
        networkMonitor.start(queue: networkQueue)
    }

    private static func isAllowedMedTrackURL(_ url: URL) -> Bool {
        let path = url.path
        return url.scheme == "https"
            && url.host == "arazshirafkan.github.io"
            && (path == "/wanger-medtrack" || path.hasPrefix("/wanger-medtrack/"))
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.cancel)
            return
        }
        if Self.isAllowedMedTrackURL(url) {
            decisionHandler(.allow)
            return
        }
        if ["https", "mailto", "tel"].contains(url.scheme ?? "") {
            UIApplication.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        guard let url = navigationAction.request.url else { return nil }
        if Self.isAllowedMedTrackURL(url) {
            webView.load(navigationAction.request)
        } else if ["https", "mailto", "tel"].contains(url.scheme ?? "") {
            UIApplication.shared.open(url)
        }
        return nil
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        navigationFailed = true
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        navigationFailed = true
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        navigationFailed = false
    }

    deinit {
        networkMonitor.cancel()
    }
}
