<?php

namespace Jankx\Extensions\MenuBuilder\Blocks;

use Jankx\Gutenberg\Block;

/**
 * Registers and renders the nested Gutenberg menu family:
 *
 * jankx/polymorphic-menu (registered by PolymorphicMenuBlock)
 *   └─ jankx/menu-wrapper
 *        └─ jankx/menu-item
 *             ├─ jankx/mega-menu-grid
 *             │    └─ jankx/menu-item *
 *             └─ jankx/dropdown-menu
 *                  └─ jankx/menu-item *
 *
 * Every render callback wraps the already-rendered inner block HTML ($content)
 * with the same classes/data attributes used by templates/menu.php, so the
 * existing frontend CSS and src/view.js keep working.
 */
class NestedMenuBlocks extends Block
{
    protected $blockId = 'jankx/menu-wrapper';

    /** @var array<string, string> */
    protected $renderMap = [
        'jankx/menu-wrapper'    => 'renderWrapper',
        'jankx/menu-item'       => 'renderItem',
        'jankx/mega-menu-grid'  => 'renderMegaGrid',
        'jankx/dropdown-menu'   => 'renderDropdown',
    ];

    /**
     * Register all nested blocks from their own block.json files.
     */
    public function register(): void
    {
        if (!$this->blockPath) {
            return;
        }

        foreach (array_keys($this->renderMap) as $name) {
            $file = rtrim($this->blockPath, '/') . '/' . basename($name) . '.block.json';
            if (!file_exists($file)) {
                continue;
            }

            $registered = register_block_type_from_metadata($file, [
                'render_callback' => [$this, $this->renderMap[$name]],
            ]);

            if ($registered instanceof \WP_Block_Type) {
                $this->fixBrokenScriptUrls($registered);
            }
        }
    }

    /* ---------------------------------------------------------------------
     * Root
     * ------------------------------------------------------------------- */

    public function renderBuilder($attributes, $content, $block): string
    {
        $a = is_array($attributes) ? $attributes : [];
        $orientation = $this->isVertical($a) ? 'vertical' : 'horizontal';
        $transform = (string) ($a['mobileTransform'] ?? 'drawer-accordion');
        $layout = (string) ($a['layout'] ?? 'header');
        $anchor = $this->anchor($block);

        $classes = [
            'wp-block-jankx-polymorphic-menu',
            'poly-frontend',
            'poly-frontend--' . $orientation,
        ];
        if (!empty($a['stickyHeader'])) {
            $classes[] = 'poly-frontend--sticky';
        }
        if (!empty($a['className'])) {
            $classes[] = trim((string) $a['className']);
        }

        $attrs = 'class="' . esc_attr(implode(' ', array_filter($classes))) . '"'
            . ' data-poly-menu'
            . ' data-orientation="' . esc_attr($orientation) . '"'
            . ' data-transform="' . esc_attr($transform) . '"';
        if ($anchor !== '') {
            $attrs .= ' id="' . esc_attr($anchor) . '"';
        }

        $html = '<div ' . $attrs . '>';

        if ($orientation === 'vertical') {
            $html .= $this->renderVerticalShell($a, $content);
        } else {
            $html .= $this->renderHeaderShell($a, $content, $layout);
        }

        $html .= $this->renderMobileSurface($block, $a, $transform);

        return $html . '</div>';
    }

    protected function renderHeaderShell(array $a, string $content, string $layout): string
    {
        $max_width = max(0, (int) ($a['widescreenMaxWidth'] ?? 0));
        $style = $max_width > 0 ? ' style="max-width:' . $max_width . 'px;margin-inline:auto;"' : '';

        $html = '<header class="poly-site-header poly-site-header--' . esc_attr($layout) . '">'
            . '<div class="poly-header-container"' . $style . '>'
            . $this->renderBrand($a)
            . $content
            . $this->renderSearch($a, $layout)
            . '<div class="poly-header-actions">' . $this->renderActions($a) . '</div>'
            . '</div></header>';

        return $html;
    }

    protected function renderVerticalShell(array $a, string $content): string
    {
        $width = max(200, (int) ($a['verticalWidth'] ?? 300));
        $expand = ($a['verticalExpandMode'] ?? 'flyout-right') === 'accordion-inline'
            ? 'accordion-inline'
            : 'flyout-right';
        $brand = (string) ($a['brandName'] ?? 'Menu');

        $brand_inner = ($a['brandLogo'] ?? '') !== ''
            ? '<img src="' . esc_url((string) $a['brandLogo']) . '" alt="' . esc_attr($brand) . '" style="height:28px;width:auto" />'
            : '<span class="poly-brand-wordmark">' . esc_html($brand) . '</span>';

        return '<aside class="poly-vertical-sidebar" style="width:' . $width . 'px">'
            . '<div class="poly-vertical-brand"><span class="poly-brand-cube">'
            . $this->svg('box', 18) . '</span>' . $brand_inner . '</div>'
            . '<div class="poly-vertical-kicker">VERTICAL NAVIGATION (' . esc_html($expand) . ')</div>'
            . $content
            . '</aside>';
    }

    /* ---------------------------------------------------------------------
     * Wrapper
     * ------------------------------------------------------------------- */

    public function renderWrapper($attributes, $content, $block): string
    {
        $context = is_array($block->context ?? null) ? $block->context : [];
        $orientation = ($context['jankx/menuOrientation'] ?? 'horizontal') === 'vertical'
            ? 'vertical'
            : 'horizontal';
        $gap = isset($context['jankx/menuGap']) ? max(0, (int) $context['jankx/menuGap']) : 24;
        $label = (string) ($attributes['label'] ?? __('Menu chính', 'jankx'));

        $class = $orientation === 'vertical' ? 'poly-vertical-nav' : 'poly-primary-nav';

        return '<nav class="' . $class . '" aria-label="' . esc_attr($label) . '"'
            . ' style="gap:' . $gap . 'px">' . $content . '</nav>';
    }

    /* ---------------------------------------------------------------------
     * Menu item
     * ------------------------------------------------------------------- */

    public function renderItem($attributes, $content, $block): string
    {
        $a = is_array($attributes) ? $attributes : [];
        $context = is_array($block->context ?? null) ? $block->context : [];
        $parent = (string) ($context['jankx/menuParent'] ?? '');

        if ($parent !== '') {
            return $this->renderPanelItem($a, $content, $parent);
        }

        $orientation = ($context['jankx/menuOrientation'] ?? 'horizontal') === 'vertical'
            ? 'vertical'
            : 'horizontal';
        $type = (string) ($a['submenuType'] ?? 'none');
        $has_panel = $type !== 'none';
        $label = (string) ($a['label'] ?? '');
        $url = (string) ($a['url'] ?? '#');
        $trigger = ($a['trigger'] ?? 'hover') === 'click' ? 'click' : 'hover';
        $id = (string) ($a['id'] ?? '');
        if ($id === '') {
            $id = 'item-' . substr(md5($label . $url), 0, 8);
        }

        $wrap_class = $orientation === 'vertical' ? 'poly-vertical-item-wrap' : 'poly-nav-item-wrap';
        if ($orientation !== 'vertical' && in_array($type, ['mega', 'half-mega'], true)) {
            $wrap_class .= ' poly-nav-item-wrap--mega';
        }

        $html = '<div class="' . $wrap_class . '" data-item-id="' . esc_attr($id)
            . '" data-trigger="' . esc_attr($trigger) . '">';

        if ($orientation === 'vertical') {
            $left = '<div class="poly-vertical-link-left">'
                . '<span class="poly-vertical-link-title">' . esc_html($label) . '</span>'
                . '<span class="poly-vertical-link-badge">' . esc_html($type) . '</span>'
                . '</div>';
            if ($has_panel) {
                $html .= '<button type="button" class="poly-vertical-link">' . $left
                    . $this->svg('chevron-right', 15) . '</button>';
            } else {
                $html .= '<a href="' . esc_url($url) . '" class="poly-vertical-link">' . $left . '</a>';
            }
        } else {
            if ($has_panel) {
                $html .= '<button type="button" class="poly-nav-link" data-action="nav-toggle">'
                    . '<span>' . esc_html($label) . '</span>'
                    . $this->svg('chevron-down', 14, 'poly-nav-chevron') . '</button>';
            } else {
                $html .= '<a href="' . esc_url($url) . '" class="poly-nav-link">'
                    . '<span>' . esc_html($label) . '</span></a>';
            }
        }

        return $html . $content . '</div>';
    }

    /**
     * Menu items living inside a panel are either a column wrapper or a
     * content block (link / heading / paragraph / buttons / search / image).
     */
    protected function renderPanelItem(array $a, string $content, string $parent): string
    {
        $role = (string) ($a['role'] ?? 'link');
        if ($role === 'column') {
            return '<div class="poly-submenu-column'
                . (!empty($a['isHighlightedCard']) ? ' is-promo-card' : '') . '">'
                . '<div class="poly-column-blocks">' . $content . '</div></div>';
        }

        $type = (string) ($a['contentType'] ?? 'link');
        $title = (string) ($a['label'] ?? '');
        $description = (string) ($a['description'] ?? '');
        $url = (string) ($a['url'] ?? '#');
        $badge = (string) ($a['badgeText'] ?? '');

        switch ($type) {
            case 'heading':
                $html = '<div class="gb-block-heading"><h4 class="gb-heading-text'
                    . ((int) ($a['level'] ?? 4) === 3 ? ' gb-heading-text--lg' : '') . '">'
                    . esc_html($title) . '</h4></div>';
                break;

            case 'paragraph':
                $html = '<p class="gb-block-paragraph">' . esc_html($description !== '' ? $description : $title) . '</p>';
                break;

            case 'buttons':
                $outline = ($a['buttonVariant'] ?? 'primary') === 'outline';
                $html = '<div class="gb-block-buttons"><button type="button" class="gb-cta-btn '
                    . ($outline ? 'gb-cta-btn--outline' : 'gb-cta-btn--primary') . '">'
                    . '<span>' . esc_html((string) ($a['buttonLabel'] ?? 'Xem thêm')) . '</span>'
                    . '</button></div>';
                break;

            case 'search':
                $html = '<div class="gb-block-search">' . $this->svg('search', 14, 'gb-search-icon')
                    . '<input type="text" class="gb-search-input" placeholder="'
                    . esc_attr((string) ($a['placeholder'] ?? 'Tìm kiếm...')) . '" /></div>';
                break;

            case 'image':
                $aspect = str_replace(':', '-', (string) ($a['imageAspect'] ?? '16:9'));
                $html = '<div class="gb-block-image"><div class="gb-image-frame aspect-' . esc_attr($aspect) . '">'
                    . '<div class="media-artwork"><span>' . esc_html($title !== '' ? $title : 'Hình ảnh') . '</span></div>'
                    . '</div><div class="gb-image-body"><div class="gb-image-title">'
                    . esc_html($title) . '</div>';
                if (!empty($a['imageCaption'])) {
                    $html .= '<p class="gb-image-caption">' . esc_html((string) $a['imageCaption']) . '</p>';
                }
                $html .= '</div></div>';
                break;

            case 'link':
            default:
                $html = '<a href="' . esc_url($url) . '" class="gb-block-nav-link">'
                    . '<div class="gb-nav-link-top">'
                    . '<span class="gb-nav-link-title">' . esc_html($title) . '</span>';
                if ($badge !== '') {
                    $html .= '<span class="gb-nav-link-pro-tag">' . esc_html($badge) . '</span>';
                } elseif ($description === '') {
                    $html .= $this->svg('arrow-right', 13, 'gb-nav-link-arrow');
                }
                $html .= '</div>';
                if ($description !== '') {
                    $html .= '<p class="gb-nav-link-desc">' . esc_html($description) . '</p>';
                }
                $html .= '</a>';
                break;
        }

        return '<div class="gb-core-block-wrapper">' . $html . $content . '</div>';
    }

    /* ---------------------------------------------------------------------
     * Panels
     * ------------------------------------------------------------------- */

    public function renderMegaGrid($attributes, $content, $block): string
    {
        $a = is_array($attributes) ? $attributes : [];
        $context = is_array($block->context ?? null) ? $block->context : [];
        $parent_type = (string) ($context['jankx/menuType'] ?? 'mega');

        $modifier = $parent_type === 'half-mega'
            ? 'poly-submenu--half-mega'
            : ($parent_type === 'flyout' ? 'poly-submenu--flyout' : 'poly-submenu--mega');
        $layout = (string) ($a['layoutMode'] ?? 'grid');
        $columns = max(1, (int) ($a['columnsCount'] ?? 1));
        $grid = $layout === 'list' ? '1fr' : 'repeat(' . $columns . ', minmax(0, 1fr))';

        $html = '<div class="poly-submenu ' . $modifier . ' anchor-item layout-' . esc_attr($layout) . '">'
            . '<div class="poly-submenu-grid" style="grid-template-columns:' . esc_attr($grid) . '">'
            . $content . '</div>';

        if (!empty($a['featuredNote'])) {
            $html .= '<div class="poly-submenu-footer">'
                . '<span class="poly-submenu-footer-note">' . esc_html((string) $a['featuredNote']) . '</span>'
                . '<span class="poly-submenu-footer-meta">MEGA · ' . $columns . ' cột</span>'
                . '</div>';
        }

        return $html . '</div>';
    }

    public function renderDropdown($attributes, $content, $block): string
    {
        $a = is_array($attributes) ? $attributes : [];
        $context = is_array($block->context ?? null) ? $block->context : [];
        $parent_type = (string) ($context['jankx/menuType'] ?? 'dropdown');
        $modifier = $parent_type === 'flyout' ? 'poly-submenu--flyout' : 'poly-submenu--dropdown';
        $layout = (string) ($a['layoutMode'] ?? 'list');

        return '<div class="poly-submenu ' . $modifier . ' anchor-item layout-' . esc_attr($layout) . '">'
            . '<div class="poly-submenu-grid" style="grid-template-columns:1fr">'
            . $content . '</div></div>';
    }

    /* ---------------------------------------------------------------------
     * Mobile surfaces
     * ------------------------------------------------------------------- */

    protected function renderMobileSurface(\WP_Block $block, array $a, string $transform): string
    {
        $items = $this->topLevelItems($block);
        if (!$items) {
            return '';
        }

        $is_push = in_array($transform, ['push-in-left', 'push-in-right'], true);
        $direction = $transform === 'push-in-right' ? 'right' : 'left';
        $is_drill = $transform === 'slide-drilldown';
        $is_fullscreen = $transform === 'fullscreen-grid';
        $brand = (string) ($a['brandName'] ?? 'Menu');
        $cta_url = (string) ($a['ctaUrl'] ?? '#');
        $cta_label = (string) ($a['ctaLabel'] ?? '');

        $accordion = '<div class="poly-accordion-list"' . ($is_drill ? ' data-drill-root' : '') . '>';
        $details = '';

        foreach ($items as $item) {
            $attr = $item->attributes ?? [];
            $type = (string) ($attr['submenuType'] ?? 'none');
            $has_panel = $type !== 'none';
            $label = (string) ($attr['label'] ?? '');
            $id = (string) ($attr['id'] ?? '');
            $panel_html = $this->renderChildren($item);

            $accordion .= '<div class="poly-accordion-item" data-item-id="' . esc_attr($id) . '">';
            if ($has_panel) {
                $action = $is_drill ? 'drill-open' : 'accordion-toggle';
                $accordion .= '<button type="button" class="poly-accordion-trigger" data-action="' . $action . '">'
                    . '<div class="poly-accordion-trigger-left">'
                    . '<span class="poly-accordion-title">' . esc_html($label) . '</span>'
                    . '<span class="poly-accordion-meta">' . esc_html($type) . '</span>'
                    . '</div>' . $this->svg('chevron-down', 16, 'poly-accordion-chevron') . '</button>';
                if (!$is_drill) {
                    $accordion .= '<div class="poly-accordion-body">' . $panel_html . '</div>';
                }
            } else {
                $accordion .= '<a href="' . esc_url((string) ($attr['url'] ?? '#')) . '" class="poly-accordion-trigger">'
                    . '<div class="poly-accordion-trigger-left"><span class="poly-accordion-title">'
                    . esc_html($label) . '</span></div></a>';
            }
            $accordion .= '</div>';

            if ($is_drill && $has_panel) {
                $details .= '<div class="poly-drill-detail" data-drill-id="' . esc_attr($id) . '" hidden>'
                    . '<button type="button" class="poly-drill-back" data-action="drill-back">'
                    . $this->svg('chevron-left', 16) . '<span>Quay lại Menu chính</span></button>'
                    . '<h3 class="poly-drill-title">' . esc_html($label) . '</h3>'
                    . '<div class="poly-compact-columns">' . $panel_html . '</div></div>';
            }
        }
        $accordion .= '</div>';

        if ($is_push) {
            return '<aside class="poly-push-drawer poly-push-drawer--' . esc_attr($direction) . '" data-push-drawer>'
                . '<div class="poly-push-drawer-header"><div class="poly-brand-lockup">'
                . '<span class="poly-brand-cube">' . $this->svg('box', 16) . '</span>'
                . '<span class="poly-brand-wordmark">' . esc_html($brand) . '</span></div>'
                . '<button type="button" class="poly-drawer-close-btn" data-action="close-push" aria-label="Đóng Push Menu">'
                . $this->svg('x', 16) . '</button></div>'
                . '<div class="poly-push-drawer-tag">Push-In Off-Canvas Menu (' . esc_html(strtoupper($direction)) . ')</div>'
                . '<div class="poly-push-drawer-body">' . $accordion . $details . '</div>'
                . '<div class="poly-push-drawer-footer"><a href="' . esc_url($cta_url) . '" class="poly-header-cta" style="width:100%">'
                . $this->svg('rocket', 14) . '<span>' . esc_html($cta_label) . '</span></a></div>'
                . '</aside><div class="poly-scrim" data-scrim></div>';
        }

        $compact_class = 'poly-compact-surface' . ($is_fullscreen ? ' poly-compact-surface--fullscreen' : '');

        return '<div class="' . $compact_class . '" data-compact-surface>'
            . '<button type="button" class="poly-compact-close-btn" data-action="close-compact">'
            . $this->svg('x', 16) . '<span>Đóng</span></button>'
            . '<div class="poly-drill-kicker">Menu Di động (' . esc_html($transform) . ')</div>'
            . $accordion . $details . '</div>';
    }

    /** @return \WP_Block[] */
    protected function topLevelItems(\WP_Block $block): array
    {
        $items = [];
        $children = $block->inner_blocks ?: [];
        foreach ($children as $child) {
            if ($child->name !== 'jankx/menu-wrapper') {
                continue;
            }
            $grandchildren = $child->inner_blocks ?: [];
            foreach ($grandchildren as $grandchild) {
                if ($grandchild->name === 'jankx/menu-item') {
                    $items[] = $grandchild;
                }
            }
        }
        return $items;
    }

    protected function renderChildren(\WP_Block $block): string
    {
        $html = '';
        $children = $block->inner_blocks ?: [];
        foreach ($children as $child) {
            $html .= $child->render();
        }
        return $html;
    }

    /* ---------------------------------------------------------------------
     * Shared bits
     * ------------------------------------------------------------------- */

    protected function isVertical(array $a): bool
    {
        return ($a['orientation'] ?? 'horizontal') === 'vertical';
    }

    protected function anchor(\WP_Block $block): string
    {
        $anchor = (string) ($block->attributes['anchor'] ?? '');
        return preg_match('/^[A-Za-z][\w:.-]*$/', $anchor) ? $anchor : '';
    }

    protected function renderBrand(array $a): string
    {
        if (array_key_exists('showBrand', $a) && empty($a['showBrand'])) {
            return '';
        }
        $brand = (string) ($a['brandName'] ?? 'Menu');
        $logo = (string) ($a['brandLogo'] ?? '');
        $mode = (string) ($a['brandMode'] ?? 'text');
        $url = (string) ($a['brandUrl'] ?? home_url('/'));

        if ($mode === 'site-title' && function_exists('get_bloginfo')) {
            $inner = esc_html(get_bloginfo('name'));
        } elseif ($logo !== '') {
            $inner = '<img src="' . esc_url($logo) . '" alt="' . esc_attr($brand) . '" style="height:32px;width:auto" />';
        } else {
            $inner = '<span class="poly-brand-cube">' . $this->svg('box', 18) . '</span>'
                . '<span class="poly-brand-wordmark">' . esc_html($brand) . '</span>';
        }

        return '<a href="' . esc_url($url) . '" class="poly-brand-lockup poly-brand-lockup--'
            . esc_attr($mode) . '">' . $inner . '</a>';
    }

    protected function renderSearch(array $a, string $layout): string
    {
        if ($layout !== 'header' || empty($a['showSearch'])) {
            return '';
        }
        $placeholder = (string) ($a['searchPlaceholder'] ?? 'Tìm kiếm...');

        return '<form role="search" method="get" action="' . esc_url(home_url('/')) . '" class="poly-header-search">'
            . '<label class="screen-reader-text">' . esc_html($placeholder) . '</label>'
            . '<div class="poly-header-search__inside">'
            . '<input class="poly-header-search__input" type="search" name="s" placeholder="'
            . esc_attr($placeholder) . '" required />'
            . '<button class="poly-header-search__button" type="submit" aria-label="Tìm">'
            . $this->svg('search', 18) . '</button></div></form>';
    }

    protected function renderActions(array $a): string
    {
        $html = '';
        $actions = is_array($a['utilityActions'] ?? null) ? $a['utilityActions'] : [];
        $login_url = function_exists('wp_login_url') ? wp_login_url() : '#';
        $login_label = (string) ($a['loginLabel'] ?? 'Đăng nhập');

        foreach ($actions as $action) {
            if (!is_array($action)) {
                continue;
            }
            $type = (string) ($action['type'] ?? 'link');
            $label = (string) ($action['label'] ?? '');
            if ($type === 'account' && function_exists('do_blocks')) {
                $html .= '<div class="poly-utility-action poly-utility-account">'
                    . do_blocks('<!-- wp:woocommerce/customer-account {"displayStyle":"icon_only","iconStyle":"line"} /-->')
                    . '</div>';
                continue;
            }
            if ($type === 'cart' && function_exists('do_blocks')) {
                $html .= '<div class="poly-utility-action poly-utility-cart">'
                    . do_blocks('<!-- wp:woocommerce/mini-cart /-->') . '</div>';
                continue;
            }
            if ($type === 'html') {
                $html .= '<div class="poly-utility-action">' . (string) ($action['html'] ?? '') . '</div>';
                continue;
            }
            $icon = (string) ($action['iconSvg'] ?? $this->svg('arrow-right', 16));
            $html .= '<a href="' . esc_url((string) ($action['url'] ?? '#')) . '"'
                . ' class="poly-utility-action poly-utility-link" aria-label="' . esc_attr($label) . '">'
                . $icon . '</a>';
        }

        if (!empty($a['showLogin']) && !$actions) {
            $html .= '<a href="' . esc_url($login_url) . '" class="poly-login-link">'
                . $this->svg('user', 14) . '<span>' . esc_html($login_label) . '</span></a>';
        }
        if (!empty($a['showCta'])) {
            $html .= '<a href="' . esc_url((string) ($a['ctaUrl'] ?? '#')) . '" class="poly-header-cta">'
                . $this->svg('rocket', 14) . '<span>' . esc_html((string) ($a['ctaLabel'] ?? '')) . '</span></a>';
        }

        $html .= '<button type="button" class="poly-mobile-toggle-btn" data-action="toggle-compact"'
            . ' aria-expanded="false" aria-label="Mở menu điều hướng">'
            . '<span class="poly-toggle-open">' . $this->svg('menu', 17)
            . '<span>' . esc_html((string) ($a['mobileToggleLabel'] ?? 'Menu')) . '</span></span>'
            . '<span class="poly-toggle-close">' . $this->svg('x', 17) . '<span>Đóng</span></span>'
            . '</button>';

        return $html;
    }

    protected function svg(string $name, int $size = 16, string $class = ''): string
    {
        static $icons = [
            'box' => '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
            'user' => '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
            'rocket' => '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/>',
            'menu' => '<path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/>',
            'x' => '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
            'chevron-down' => '<path d="m6 9 6 6 6-6"/>',
            'chevron-right' => '<path d="m9 18 6-6-6-6"/>',
            'chevron-left' => '<path d="m15 18-6-6 6-6"/>',
            'arrow-right' => '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
            'search' => '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
        ];

        if (!isset($icons[$name])) {
            return '';
        }

        return '<svg xmlns="http://www.w3.org/2000/svg" width="' . $size . '" height="' . $size . '"'
            . ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"'
            . ' stroke-linecap="round" stroke-linejoin="round"'
            . ($class !== '' ? ' class="' . esc_attr($class) . '"' : '')
            . ' aria-hidden="true" focusable="false">' . $icons[$name] . '</svg>';
    }
}
