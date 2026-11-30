<?php
use PHPUnit\Framework\TestCase;

final class PolymorphicMenuBlockTest extends TestCase
{
    private function makeBlock(): MenuBuilderTestBlock
    {
        return new MenuBuilderTestBlock(dirname(__DIR__, 2) . '/build');
    }

    public function test_default_schema_renders_navigation(): void
    {
        $block = $this->makeBlock();
        $html = $block->render([], '', null);
        $this->assertStringContainsString('poly-frontend', $html);
        $this->assertStringContainsString('data-poly-menu', $html);
        $this->assertStringContainsString('Danh mục sách', $html);
    }

    public function test_custom_schema_renders_items_and_submenu(): void
    {
        $block = $this->makeBlock();
        $html = $block->render([
            'schema' => [
                'attributes' => [
                    'orientation' => 'horizontal',
                    'showBrand' => false,
                    'showCta' => false,
                    'showLogin' => false,
                    'mobileToggleLabel' => 'Menu',
                ],
                'items' => [[
                    'id' => 'i1',
                    'label' => 'Mega',
                    'url' => '#',
                    'submenuType' => 'mega',
                    'layoutMode' => 'grid',
                    'columnsCount' => 2,
                    'widthPreset' => 'full',
                    'trigger' => 'hover',
                    'columns' => [[
                        'id' => 'c1',
                        'title' => 'COL',
                        'span' => 1,
                        'blocks' => [[
                            'id' => 'b1',
                            'blockName' => 'core/navigation-link',
                            'attributes' => ['title' => 'Link A', 'url' => '/a', 'description' => 'Desc'],
                        ]],
                    ]],
                ]],
            ],
        ], '', null);

        $this->assertStringContainsString('Mega', $html);
        $this->assertStringContainsString('Link A', $html);
        $this->assertStringContainsString('poly-submenu--mega', $html);
        $this->assertStringNotContainsString('poly-brand-lockup', $html);
        $this->assertStringNotContainsString('poly-header-cta', $html);
    }

    public function test_invalid_schema_falls_back_to_default(): void
    {
        $block = $this->makeBlock();
        $schema = $block->exposeResolveSchema(['schema' => ['broken' => true]]);
        $this->assertIsArray($schema);
        $this->assertNotEmpty($schema['items']);
        $this->assertSame('horizontal', $schema['attributes']['orientation']);
    }

    public function test_mobile_toggle_uses_custom_label(): void
    {
        $block = $this->makeBlock();
        $html = $block->render([
            'schema' => [
                'attributes' => ['mobileToggleLabel' => 'Danh mục', 'showBrand' => false, 'showCta' => false, 'showLogin' => false],
                'items' => [['id'=>'n1','label'=>'Home','url'=>'/','submenuType'=>'none','layoutMode'=>'list','columnsCount'=>1,'widthPreset'=>'auto','trigger'=>'hover','columns'=>[]]],
            ],
        ], '', null);
        $this->assertStringContainsString('Danh mục', $html);
    }
}
