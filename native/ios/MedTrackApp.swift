import Foundation
import SwiftUI
import WebKit

@main
struct WangerMedTrackApp: App {
    init() {
        let marker = "medtrack.native.installMarker"
        if !UserDefaults.standard.bool(forKey: marker) {
            try? NativeAlarmSessionStore.clear()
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

final class Coordinator {
    let bridge = MedTrackAlarmBridge()
}
