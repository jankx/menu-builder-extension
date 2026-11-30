<?php

namespace Jankx\Extensions\MenuBuilder;

use Jankx\Extensions\AbstractExtension;

class MenuBuilderExtension extends AbstractExtension
{
    public function init(): void
    {
        $this->name = 'menu-builder';
        $this->version = '1.0.0';
        $this->description = 'Polymorphic Menu Builder block for Gutenberg.';
        $this->author = 'Jankx';
    }

    public function register_hooks(): void
    {
        add_action('jankx/gutenberg/register-blocks', [$this, 'register_extension_blocks'], 10, 2);
        add_filter('block_type_metadata', [$this, 'allow_navigation_blocks_in_menu'], 10, 1);
    }

    /**
     * Core navigation link/submenu blocks normally declare core/navigation as
     * parent, which hides them from every other inserter. Remove that single
     * constraint so they can also be used inside the polymorphic menu family.
     */
    public function allow_navigation_blocks_in_menu(array $metadata): array
    {
        if (in_array($metadata['name'] ?? '', ['core/navigation-link', 'core/navigation-submenu'], true)) {
            unset($metadata['parent']);
        }

        return $metadata;
    }

    public function register_extension_blocks($repository, $app): void
    {
        require_once __DIR__ . '/includes/Blocks/PolymorphicMenuBlock.php';
        require_once __DIR__ . '/includes/Blocks/NestedMenuBlocks.php';

        $legacy = $app->make(\Jankx\Extensions\MenuBuilder\Blocks\PolymorphicMenuBlock::class);
        $legacy->setBlockPath($this->get_extension_path() . '/build');
        $repository->registerBlock($legacy);

        $nested = $app->make(\Jankx\Extensions\MenuBuilder\Blocks\NestedMenuBlocks::class);
        $nested->setBlockPath($this->get_extension_path() . '/build');
        $repository->registerBlock($nested);
    }
}
