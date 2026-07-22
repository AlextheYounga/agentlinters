<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once __DIR__.'/../../vendor/autoload.php';

final class NoDuplicatedStateTest extends TestCase
{
    private const PATH_SUFFIXES = ['.gpg', '.service', '.sh', '.socket', '.toml'];

    /** @return list<string> */
    private static function collectSourceFiles(): array
    {
        $projectRoot = dirname(__DIR__, 2);
        $srcDirs = ['src', 'app'];
        $files = [];
        foreach ($srcDirs as $dir) {
            $path = $projectRoot.'/'.$dir;
            if (! is_dir($path)) {
                continue;
            }
            $iterator = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($path, RecursiveDirectoryIterator::SKIP_DOTS)
            );
            foreach ($iterator as $file) {
                if (! $file instanceof SplFileInfo) {
                    continue;
                }

                if ($file->getExtension() === 'php') {
                    $realPath = $file->getRealPath();
                    if ($realPath !== false) {
                        $files[] = $realPath;
                    }
                }
            }
        }

        return $files;
    }

    /** @return list<string> */
    private static function stringLiterals(string $line): array
    {
        $values = [];
        if (preg_match_all('/"(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'/', $line, $matches)) {
            foreach ($matches[0] as $raw) {
                $inner = substr($raw, 1, -1);
                $value = preg_replace('/\\\\(.)/', '$1', $inner);
                $values[] = $value;
            }
        }

        return $values;
    }

    private static function isPathLike(string $value): bool
    {
        if (str_contains($value, '/') || str_starts_with($value, '.')) {
            return true;
        }
        foreach (self::PATH_SUFFIXES as $suffix) {
            if (str_ends_with($value, $suffix)) {
                return true;
            }
        }

        return false;
    }

    private static function isEnvVarLike(string $value): bool
    {
        return strlen($value) >= 3 && ctype_upper(str_replace('_', '', $value));
    }

    private static function isConfigLike(string $value): bool
    {
        return str_contains($value, '_')
            && $value === strtolower($value)
            && (bool) preg_match('/^[a-z][a-z0-9_]*$/', $value);
    }

    /** @return ('path'|'env'|'config'|null) */
    private static function classify(string $value): ?string
    {
        if (self::isPathLike($value)) {
            return 'path';
        }
        if (self::isEnvVarLike($value)) {
            return 'env';
        }
        if (self::isConfigLike($value)) {
            return 'config';
        }

        return null;
    }

    public function test_no_duplicated_state(): void
    {
        $files = self::collectSourceFiles();
        $projectRoot = dirname(__DIR__, 2);

        $noiseSet = ['.' => true, '{}/' => true, '{}' => true];

        /** @var array<string, array{kind: string, value: string, hits: list<string>}> */
        $seen = [];

        foreach ($files as $realPath) {
            $code = file_get_contents($realPath);
            if ($code === false) {
                continue;
            }

            $rel = ltrim(substr($realPath, strlen($projectRoot)), '/');

            foreach (explode("\n", $code) as $i => $line) {
                $lineno = $i + 1;
                if (str_contains($line, '$_ENV') || str_contains($line, 'getenv(')) {
                    continue;
                }

                foreach (self::stringLiterals($line) as $value) {
                    $kind = self::classify($value);
                    if ($kind === null || isset($noiseSet[$value])) {
                        continue;
                    }

                    $key = "$kind:$value";
                    if (! isset($seen[$key])) {
                        $seen[$key] = ['kind' => $kind, 'value' => $value, 'hits' => []];
                    }
                    $seen[$key]['hits'][] = "$rel:$lineno ".trim($line);
                }
            }
        }

        $violations = [];
        foreach ($seen as $entry) {
            if (count($entry['hits']) < 2) {
                continue;
            }
            $fileSet = [];
            foreach ($entry['hits'] as $hit) {
                $fileSet[explode(':', $hit)[0]] = true;
            }
            if (count($fileSet) < 2) {
                continue;
            }
            $violations[] = sprintf(
                '  %s "%s": %s',
                $entry['kind'],
                $entry['value'],
                implode('; ', $entry['hits'])
            );
        }

        sort($violations);

        $this->assertEmpty($violations, "Duplicated state literals found:\n".implode("\n", $violations));
    }
}
