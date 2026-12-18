#!/usr/bin/env swift

import Foundation
import PDFKit

struct StudyPage: Encodable {
    let number: Int
    let text: String
}

struct StudyDocument: Encodable {
    let title: String
    let pages: [StudyPage]
}

struct ExtractionError: LocalizedError {
    let errorDescription: String?

    init(_ message: String) {
        errorDescription = message
    }
}

let projectRoot = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
let expectedName = "아카이브 통합 정리(시험 직전) 기출 표시.pdf"

func extract() throws {
    var input: URL?
    var output = projectRoot.appendingPathComponent(".nclex-local-pdf-study.json")
    var arguments = CommandLine.arguments.dropFirst().makeIterator()
    while let flag = arguments.next() {
        guard ["--input", "--output"].contains(flag), let value = arguments.next() else {
            throw ExtractionError("Usage: swift scripts/extract_pdf_study.swift [--input PDF] [--output JSON]")
        }
        if flag == "--input" {
            input = URL(fileURLWithPath: value)
        } else {
            output = URL(fileURLWithPath: value)
        }
    }

    let source: URL
    if let input {
        source = input
    } else {
        let entries = try FileManager.default.contentsOfDirectory(at: projectRoot, includingPropertiesForKeys: nil)
        let matches = entries.filter { $0.lastPathComponent.precomposedStringWithCanonicalMapping == expectedName }
        guard matches.count == 1 else {
            throw ExtractionError("Expected one local copy of \(expectedName); specify --input.")
        }
        source = matches[0]
    }
    guard source.resolvingSymlinksInPath() != output.resolvingSymlinksInPath() else {
        throw ExtractionError("Input and output paths must differ.")
    }
    guard let pdf = PDFDocument(url: source), !pdf.isLocked, pdf.pageCount > 0 else {
        throw ExtractionError("Cannot open the PDF or it has no readable pages.")
    }

    let pages = (0..<pdf.pageCount).map { index in
        let text = (pdf.page(at: index)?.string ?? "")
            .replacingOccurrences(of: "\r\n", with: "\n")
            .replacingOccurrences(of: "\r", with: "\n")
            .precomposedStringWithCanonicalMapping
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return StudyPage(number: index + 1, text: text)
    }
    let title = source.deletingPathExtension().lastPathComponent.precomposedStringWithCanonicalMapping
    let data = StudyDocument(title: title, pages: pages)
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
    try encoder.encode(data).write(to: output, options: .atomic)
    print("Wrote \(pages.count) PDF pages (\(pages.filter { !$0.text.isEmpty }.count) with text).")
}

do {
    try extract()
} catch {
    FileHandle.standardError.write(Data("\(error.localizedDescription)\n".utf8))
    exit(1)
}
