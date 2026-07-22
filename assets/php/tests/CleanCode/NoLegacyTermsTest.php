<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once __DIR__.'/../../vendor/autoload.php';

final class NoLegacyTermsTest extends TestCase
{
    private const LEGACY_TERMS = ['legacy', 'temporary', 'hack', 'workaround', 'backcompat', 'deprecated'];

    /** @return list<array{string, string}> */
    public static function sourceFileProvider(): array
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
                    if ($realPath === false) {
                        continue;
                    }

                    $files[] = [$realPath, $file->getPathname()];
                }
            }
        }

        return $files;
    }

    /** @dataProvider sourceFileProvider */
    public function test_no_legacy_terms(string $realPath, string $label): void
    {
        $code = file_get_contents($realPath);
        if ($code === false) {
            $this->markTestSkipped("Cannot read $label");

            return;
        }

        $projectRoot = dirname(__DIR__, 2);
        $rel = ltrim(substr($realPath, strlen($projectRoot)), '/');

        $violations = [];
        foreach (explode("\n", $code) as $i => $line) {
            $lineno = $i + 1;
            $found = [];
            foreach (self::LEGACY_TERMS as $term) {
                if (stripos($line, $term) !== false) {
                    $found[] = $term;
                }
            }
            if ($found === []) {
                continue;
            }

            $violations[] = sprintf(
                '  %s:%d: %s [%s]',
                $rel,
                $lineno,
                trim($line),
                implode(', ', $found)
            );
        }

        $this->assertEmpty($violations, "Legacy-language terms found:\n".implode("\n", $violations));
    }
}
