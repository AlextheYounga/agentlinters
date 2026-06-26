# frozen_string_literal: true

# Test: source files must stay at or below 400 lines.
# Structural scan — no type inference needed.

require "minitest/autorun"
require "pathname"

PROJECT_ROOT = Pathname.new(__dir__).expand_path.parent.parent.freeze
SRC_DIRS = %w[src app lib].freeze
IGNORE_DIRS = %w[vendor node_modules dist build coverage test spec].freeze
MAX_LINES = 400

def source_files
  SRC_DIRS.flat_map do |dir|
    path = PROJECT_ROOT.join(dir)
    next [] unless File.directory?(path)

    Dir.glob(path.join("**/*.rb").to_s).select do |f|
      rel = Pathname.new(f).relative_path_from(PROJECT_ROOT).to_s
      IGNORE_DIRS.none? { |ig| rel.include?(ig) }
    end
  end
end

SOURCE_FILES = source_files.freeze

SOURCE_FILES.each do |filepath|
  define_method("test_file_too_long_in_#{filepath.gsub(/[^a-zA-Z0-9]/, '_')}") do
    code = File.read(filepath)
    parts = code.split("\n", -1)
    line_count = code.empty? ? 0 : (parts.last == "" ? parts.length - 1 : parts.length)
    rel = Pathname.new(filepath).relative_path_from(PROJECT_ROOT).to_s

    assert_operator line_count, :<=, MAX_LINES,
                    "#{rel}: #{line_count} lines (max #{MAX_LINES})"
  end
end
