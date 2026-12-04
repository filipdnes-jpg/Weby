// Prípad Eva – iOS obal pre webovú hru.
// Hra (pripad-eva/) je pribalená v appke a servíruje sa cez vlastnú schému app://local/,
// takže fetch() na mp3, localStorage aj <audio> fungujú ako na webe, aj offline.

import UIKit
import WebKit
import AVFoundation

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Zvuk hrá aj pri stíšenom prepínači a ide do slúchadiel.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
        try? AVAudioSession.sharedInstance().setActive(true)

        let w = UIWindow(frame: UIScreen.main.bounds)
        w.backgroundColor = .black
        w.rootViewController = GameViewController()
        w.makeKeyAndVisible()
        window = w

        // Počas počúvania nezhasína obrazovka.
        application.isIdleTimerDisabled = true
        return true
    }
}

final class GameViewController: UIViewController, WKScriptMessageHandler {
    private var web: WKWebView!

    override func loadView() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: "app")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        // navigator.vibrate na iOS neexistuje → presmerujeme na haptiku telefónu.
        let js = """
        navigator.vibrate = function(p){
          try { window.webkit.messageHandlers.haptic.postMessage(Array.isArray(p) ? (p[0]||10) : (p||10)); } catch(e) {}
          return true;
        };
        """
        config.userContentController.addUserScript(
            WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController.add(self, name: "haptic")

        web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = .black
        web.scrollView.backgroundColor = .black
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.scrollView.isScrollEnabled = false
        web.allowsBackForwardNavigationGestures = false
        web.allowsLinkPreview = false
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        web.load(URLRequest(url: URL(string: "app://local/index.html")!))
    }

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    // Aby swipe dole pri rozhodnutí neotváral tak ľahko Control Center / notifikácie.
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .portrait }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        let ms = (message.body as? NSNumber)?.doubleValue ?? 10
        let style: UIImpactFeedbackGenerator.FeedbackStyle = ms < 8 ? .light : (ms < 13 ? .medium : .heavy)
        UIImpactFeedbackGenerator(style: style).impactOccurred()
    }
}

/// Servíruje súbory z priečinka `web` v balíčku appky, vrátane Range požiadaviek (potrebné pre <audio>).
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private let root = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true)

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let file = root.appendingPathComponent(String(path.dropFirst()))

        guard file.standardizedFileURL.path.hasPrefix(root.standardizedFileURL.path),
              let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            let resp = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: [:])!
            task.didReceive(resp)
            task.didReceive(Data())
            task.didFinish()
            return
        }

        let total = data.count
        var headers: [String: String] = [
            "Content-Type": mime(for: file.pathExtension),
            "Accept-Ranges": "bytes",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-cache",
        ]

        if let range = task.request.value(forHTTPHeaderField: "Range"),
           let (start, end) = parseRange(range, total: total) {
            let slice = data.subdata(in: start..<(end + 1))
            headers["Content-Range"] = "bytes \(start)-\(end)/\(total)"
            headers["Content-Length"] = "\(slice.count)"
            let resp = HTTPURLResponse(url: url, statusCode: 206, httpVersion: "HTTP/1.1", headerFields: headers)!
            task.didReceive(resp)
            task.didReceive(slice)
        } else {
            headers["Content-Length"] = "\(total)"
            let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!
            task.didReceive(resp)
            task.didReceive(data)
        }
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    private func parseRange(_ header: String, total: Int) -> (Int, Int)? {
        guard total > 0, header.hasPrefix("bytes=") else { return nil }
        let spec = header.dropFirst(6).split(separator: ",").first.map(String.init) ?? ""
        let parts = spec.split(separator: "-", omittingEmptySubsequences: false).map(String.init)
        guard parts.count == 2 else { return nil }
        var start: Int, end: Int
        if parts[0].isEmpty {                       // bytes=-500
            guard let n = Int(parts[1]) else { return nil }
            start = max(0, total - n); end = total - 1
        } else {
            guard let s = Int(parts[0]) else { return nil }
            start = s
            end = Int(parts[1]) ?? (total - 1)
        }
        end = min(end, total - 1)
        guard start <= end else { return nil }
        return (start, end)
    }

    private func mime(for ext: String) -> String {
        switch ext.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js": return "application/javascript"
        case "css": return "text/css"
        case "json": return "application/json"
        case "mp3": return "audio/mpeg"
        case "m4a": return "audio/mp4"
        case "wav": return "audio/wav"
        case "ogg": return "audio/ogg"
        case "jpg", "jpeg": return "image/jpeg"
        case "png": return "image/png"
        case "svg": return "image/svg+xml"
        case "webp": return "image/webp"
        default: return "application/octet-stream"
        }
    }
}
