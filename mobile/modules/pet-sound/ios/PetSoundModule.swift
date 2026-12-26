import CoreMedia
import ExpoModulesCore
import SoundAnalysis

private enum AnalysisError: Error {
  case invalidRecording, unsupported, incomplete
}

private final class Results: NSObject, SNResultsObserving {
  private let duration: Int
  private(set) var failed = false
  private(set) var windows = [[String: Double]]()

  init(duration: Int) {
    self.duration = duration
    super.init()
  }

  func request(_ request: SNRequest, didProduce result: SNResult) {
    guard let result = result as? SNClassificationResult else { return }
    let start = max(0, (result.timeRange.start.seconds * 1000).rounded())
    let end = min(Double(duration), (result.timeRange.end.seconds * 1000).rounded())
    guard end > start else { return }
    var bark = 0.0
    var speech = 0.0
    for item in result.classifications {
      switch item.identifier {
      case "dog_bark", "bark", "dog_barking":
        bark = max(bark, item.confidence)
      case "speech", "conversation", "child_speech":
        speech = max(speech, item.confidence)
      default: break
      }
    }
    windows.append(["startMs": start, "endMs": end, "bark": bark, "speech": speech])
  }

  func request(_ request: SNRequest, didFailWithError error: Error) {
    failed = true
  }
}

public final class PetSoundModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PetSound")
    AsyncFunction("analyze") { (name: String, duration: Int) throws -> [[String: Double]] in
      guard name.range(of: "^paw-[0-9]+-[0-9]+$", options: .regularExpression) != nil,
            (5000...30000).contains(duration) else { throw AnalysisError.invalidRecording }
      let cache = try FileManager.default.url(for: .cachesDirectory, in: .userDomainMask,
                                               appropriateFor: nil, create: false)
      let file = cache.appendingPathComponent("ExpoAudio").appendingPathComponent(name + ".m4a")
      let analyzer = try SNAudioFileAnalyzer(url: file)
      let classifier = try SNClassifySoundRequest(classifierIdentifier: .version1)
      guard !Set(classifier.knownClassifications).isDisjoint(with: ["dog_bark", "bark", "dog_barking"])
      else { throw AnalysisError.unsupported }
      let results = Results(duration: duration)
      try analyzer.add(classifier, withObserver: results)
      analyzer.analyze()
      guard !results.failed else { throw AnalysisError.incomplete }
      return results.windows
    }
  }
}
