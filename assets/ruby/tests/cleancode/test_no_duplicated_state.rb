# frozen_string_literal: true

# Test: no duplicated state literals.
# Detects repeated path, env-var, and config-key string literals across
# production source files. Centralize intentional state into constants.

require "minitest/autorun"
require "pathname"

PROJECT_ROOT = Pathname.new(__dir__).expand_path.parent.parent.freeze
SRC_DIRS = %w[src app lib].freeze
IGNORE_DIRS = %w[vendor node_modules dist build coverage test spec].freeze
NOISE_VALUES = %w[. {}/ {}].to_set.freeze

PATH_SUFFIXES = %w[.gpg .service .sh .socket .toml].freeze

STRING_RE = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/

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

def string_literals(line)
  line.scan(STRING_RE).map { |raw| raw[1..-2].gsub(/\\(.)/, '\1') }
end

def path_like?(value)
  value.include?("/") ||
    value.start_with?(".") ||
    PATH_SUFFIXES.any? { |s| value.end_with?(s) }
end

def env_var_like?(value)
  value.length >= 3 && /\A[A-Z][A-Z0-9_]*\z/.match?(value)
end

def config_like?(value)
  value.include?("_") && /\A[a-z][a-z0-9_]*\z/.match?(value)
end

def classify(value)
  return :path if path_like?(value)
  return :env if env_var_like?(value)
  return :config if config_like?(value)
  nil
end

def collect_duplicated_state
  seen = Hash.new { |h, k| h[k] = [] }

  source_files.each do |filepath|
    rel = Pathname.new(filepath).relative_path_from(PROJECT_ROOT).to_s
    code = File.read(filepath)

    code.each_line.with_index(1) do |line, lineno|
      next if line.include?("ENV[")
      string_literals(line).each do |value|
        kind = classify(value)
        next unless kind
        next if NOISE_VALUES.include?(value)

        seen["#{kind}:#{value}"] << "#{rel}:#{lineno} #{line.strip}"
      end
    end
  end

  violations = []
  seen.each do |key, hits|
    next if hits.length < 2
    files = hits.map { |h| h.split(":")[0] }
    next if files.uniq.length < 2

    kind, value = key.split(":", 2)
    violations << "  #{kind} \"#{value}\": #{hits.join('; ')}"
  end

  violations.sort
end

VIOLATIONS = collect_duplicated_state.freeze

def test_no_duplicated_state
  assert_empty VIOLATIONS, "Duplicated state literals found:\n#{VIOLATIONS.join("\n")}"
end
