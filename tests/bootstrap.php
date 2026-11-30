<?php
// Minimal bootstrap for Menu Builder unit tests.
// Runs inside WordPress when available; falls back to stubs for isolated render tests.

if (!defined('ABSPATH')) {
    $wpLoad = dirname(__DIR__, 5) . '/wp-load.php';
    if (file_exists($wpLoad)) {
        require $wpLoad;
    }
}

if (!function_exists('esc_html')) {
    function esc_html($text) { return htmlspecialchars((string) $text, ENT_QUOTES, 'UTF-8'); }
}
if (!function_exists('esc_attr')) {
    function esc_attr($text) { return htmlspecialchars((string) $text, ENT_QUOTES, 'UTF-8'); }
}
if (!function_exists('esc_url')) {
    function esc_url($url) { return filter_var($url, FILTER_SANITIZE_URL) ?: ''; }
}
if (!function_exists('home_url')) {
    function home_url($path = '/') { return 'https://example.test' . $path; }
}
if (!function_exists('wp_login_url')) {
    function wp_login_url() { return 'https://example.test/wp-login.php'; }
}

require_once dirname(__DIR__) . '/includes/Blocks/PolymorphicMenuBlock.php';

class MenuBuilderTestBlock extends \Jankx\Extensions\MenuBuilder\Blocks\PolymorphicMenuBlock {
    public function __construct($path) { $this->blockPath = $path; }
    public function exposeResolveSchema(array $attributes): ?array { return $this->resolveSchema($attributes); }
}
