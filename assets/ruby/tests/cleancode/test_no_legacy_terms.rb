# frozen_string_literal: true

# Test: no legacy-language smell terms.
# Flags comments, identifiers, and string literals that describe code
# as `legacy`, `temporary`, `hack`, `workaround`, `backcompat`, or `deprecated`.

require "minitest/autorun"
require "pathname"

PROJECT_ROOT = Pathname.new(__dir__).expand_path.parent.parent.freeze
SRC_DIRS = %w[src app lib].freeze
IGNORE_DIRS = %w[vendor node_modules dist build coverage test spec].freeze
LEGACY_TERMS = %w[legacy temporary hack workaround backcompat deprecated].freeze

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
  define_method("test_no_legacy_terms_in_#{filepath.gsub(/[^a-zA-Z0-9]/, '_')}") do
    code = File.read(filepath)
    rel = Pathname.new(filepath).relative_path_from(PROJECT_ROOT).to_s

    violations = []
    code.each_line.with_index(1) do |line, lineno|
      found = LEGACY_TERMS.select { |t| line.downcase.include?(t) }
      next if found.empty?

      violations << "  #{rel}:#{lineno}: #{line.strip} [#{found.join(', ')}]"
    end

    assert_empty violations, "Legacy-language terms found:\n#{violations.join("\n")}"
  end
end
