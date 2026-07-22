<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once __DIR__.'/../../vendor/autoload.php';

final class FileTooLongTest extends TestCase
{
    private const MAX_LINES = 400;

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

                    $files[$file->getPathname()] = [$realPath, $file->getPathname()];
                }
            }
        }

        return $files;
    }

    /**
     * @dataProvider sourceFileProvider
     */
    #[PHPUnit\Framework\Attributes\DataProvider('sourceFileProvider')]
    public function test_file_too_long(string $realPath, string $label): void
    {
        $code = file_get_contents($realPath);
        if ($code === false) {
            $this->markTestSkipped("Cannot read $label");

            return;
        }

        $projectRoot = dirname(__DIR__, 2);
        $rel = ltrim(substr($realPath, strlen($projectRoot)), '/');

        if ($code === '') {
            $lineCount = 0;
        } else {
            $parts = explode("\n", $code);
            $lineCount = end($parts) === '' ? count($parts) - 1 : count($parts);
        }

        $this->assertLessThanOrEqual(
            self::MAX_LINES,
            $lineCount,
            "$rel: $lineCount lines (max ".self::MAX_LINES.')'
        );
    }
}
