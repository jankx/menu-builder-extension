/**
 * Nested Gutenberg block family for the Polymorphic Menu Builder.
 *
 * jankx/polymorphic-menu > jankx/menu-wrapper > jankx/menu-item
 *   > (jankx/mega-menu-grid > jankx/menu-item *)
 *   > (jankx/dropdown-menu  > jankx/menu-item *)
 *
 * Plain JS using WordPress globals so it can be shipped without a build step.
 * Also exposes window.JankxMenuNested.schemaToBlocks() so the legacy schema
 * block can offer a one-click conversion.
 */
(function () {
  'use strict';

  var e = wp.element.createElement;
  var Fragment = wp.element.Fragment;
  var useState = wp.element.useState;
  var useEffect = wp.element.useEffect;
  var blocks = wp.blocks;
  var editor = wp.blockEditor;
  var ui = wp.components;
  var data = wp.data;
  var __ = wp.i18n.__;

  var MENU_BUILDER = 'jankx/polymorphic-menu';
  var MENU_WRAPPER = 'jankx/menu-wrapper';
  var MENU_ITEM = 'jankx/menu-item';
  var MEGA_GRID = 'jankx/mega-menu-grid';
  var DROPDOWN = 'jankx/dropdown-menu';

  function field(label, value, onChange, help) {
    return e(ui.TextControl, {
      label: label,
      value: value === undefined || value === null ? '' : value,
      onChange: onChange,
      help: help
    });
  }

  function textarea(label, value, onChange, rows) {
    return e(ui.TextareaControl, {
      label: label,
      value: value === undefined || value === null ? '' : value,
      rows: rows || 2,
      onChange: onChange
    });
  }

  function select(label, value, options, onChange) {
    return e(ui.SelectControl, {
      label: label,
      value: value,
      options: options,
      onChange: onChange
    });
  }

  function toggle(label, checked, onChange) {
    return e(ui.ToggleControl, {
      label: label,
      checked: !!checked,
      onChange: onChange
    });
  }

  function number(label, value, onChange) {
    return e(ui.TextControl, {
      type: 'number',
      label: label,
      value: value === undefined || value === null ? '' : value,
      onChange: function (next) {
        onChange(parseFloat(next) || 0);
      }
    });
  }

  function body(title, children, initialOpen) {
    return e(ui.PanelBody, { title: title, initialOpen: initialOpen !== false }, children);
  }

  function patch(props, key, value) {
    var next = {};
    next[key] = value;
    props.setAttributes(next);
  }

  /* ---------------------------------------------------------------------- */
  /* Frontend-shaped preview helpers                                         */
  /* ---------------------------------------------------------------------- */

  var ICONS = {
    box: [
      ['path', 'M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z'],
      ['path', 'm3.3 7 8.7 5 8.7-5'],
      ['path', 'M12 22V12']
    ],
    user: [
      ['path', 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2'],
      ['circle', 12, 7, 4]
    ],
    rocket: [
      ['path', 'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z'],
      ['path', 'm12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z']
    ],
    menu: [
      ['path', 'M4 5h16'],
      ['path', 'M4 12h16'],
      ['path', 'M4 19h16']
    ],
    x: [['path', 'M18 6 6 18'], ['path', 'm6 6 12 12']],
    'chevron-down': [['path', 'm6 9 6 6 6-6']],
    'chevron-right': [['path', 'm9 18 6-6-6-6']],
    'chevron-left': [['path', 'm15 18-6-6 6-6']],
    'arrow-right': [['path', 'M5 12h14'], ['path', 'm12 5 7 7-7 7']],
    search: [
      ['path', 'm21 21-4.34-4.34'],
      ['circle', 11, 11, 8]
    ]
  };

  function icon(name, size, className) {
    var shapes = ICONS[name] || [];
    return e(
      'svg',
      {
        xmlns: 'http://www.w3.org/2000/svg',
        width: size || 16,
        height: size || 16,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        className: className || undefined,
        'aria-hidden': true,
        focusable: 'false'
      },
      shapes.map(function (shape) {
        return shape[0] === 'circle'
          ? e('circle', { cx: shape[1], cy: shape[2], r: shape[3] })
          : e('path', { d: shape[1] });
      })
    );
  }

  /* The frontend renders get_bloginfo('name') for the site-title mode
   * (templates/menu.php). Mirror it so the canvas shows the real brand. */
  function currentSiteTitle() {
    try {
      var core = data.select('core');
      var info = core && typeof core.getSiteInfo === 'function' ? core.getSiteInfo() : null;
      var title = (info && (info.siteTitle || info.title || info.name)) || '';
      if (!title && core && typeof core.getEntityRecord === 'function') {
        var root = core.getEntityRecord('root', '/');
        title = (root && (root.name || root.title)) || '';
      }
      return String(title || '');
    } catch (err) {
      return '';
    }
  }

  function brandPreview(a) {
    if (a.showBrand === false) {
      return null;
    }
    var mode = a.brandMode || 'site-title';
    var name = a.brandName || __('Menu');
    var inner;

    if (a.brandLogo) {
      inner = e('img', { src: a.brandLogo, alt: name, style: { height: 32, width: 'auto' } });
    } else if (mode === 'site-title') {
      inner = currentSiteTitle() || name;
    } else {
      inner = e(
        Fragment,
        null,
        e('span', { className: 'poly-brand-cube' }, icon('box', 18)),
        e('span', { className: 'poly-brand-wordmark' }, name)
      );
    }

    return e(
      'a',
      { href: a.brandUrl || '/', className: 'poly-brand-lockup poly-brand-lockup--' + mode },
      inner
    );
  }

  function searchPreview(a, layout) {
    if (layout !== 'header' || !a.showSearch) {
      return null;
    }
    var placeholder = a.searchPlaceholder || __('Tìm kiếm...');
    return e(
      'form',
      { role: 'search', method: 'get', action: '/', className: 'poly-header-search' },
      e('label', { className: 'screen-reader-text' }, placeholder),
      e(
        'div',
        { className: 'poly-header-search__inside' },
        e('input', {
          className: 'poly-header-search__input',
          type: 'search',
          name: 's',
          placeholder: placeholder,
          readOnly: true
        }),
        e('button', {
          className: 'poly-header-search__button',
          type: 'submit',
          'aria-label': __('Tìm')
        }, icon('search', 18))
      )
    );
  }

  function actionsPreview(a) {
    var children = [];
    var actions = Array.isArray(a.utilityActions) ? a.utilityActions : [];

    actions.forEach(function (action) {
      if (!action || typeof action !== 'object') {
        return;
      }
      if (action.type === 'html') {
        children.push(e('div', {
          className: 'poly-utility-action',
          dangerouslySetInnerHTML: { __html: String(action.html || '') }
        }));
        return;
      }
      children.push(e(
        'a',
        {
          href: action.url || '#',
          className: 'poly-utility-action poly-utility-link',
          'aria-label': action.label || ''
        },
        action.iconSvg
          ? e('span', { dangerouslySetInnerHTML: { __html: String(action.iconSvg) } })
          : icon('arrow-right', 16)
      ));
    });

    if (a.showLogin && !actions.length) {
      children.push(e(
        'a',
        { href: '#', className: 'poly-login-link' },
        icon('user', 14),
        e('span', null, a.loginLabel || __('Đăng nhập'))
      ));
    }
    if (a.showCta) {
      children.push(e(
        'a',
        { href: a.ctaUrl || '#', className: 'poly-header-cta' },
        icon('rocket', 14),
        e('span', null, a.ctaLabel || '')
      ));
    }

    children.push(e(
      'button',
      {
        type: 'button',
        className: 'poly-mobile-toggle-btn',
        'data-action': 'toggle-compact',
        'aria-expanded': 'false',
        'aria-label': __('Mở menu điều hướng')
      },
      e('span', { className: 'poly-toggle-open' }, icon('menu', 17), e('span', null, a.mobileToggleLabel || __('Menu'))),
      e('span', { className: 'poly-toggle-close' }, icon('x', 17), e('span', null, __('Đóng')))
    ));

    return children;
  }

  /* Gutenberg resolves a DOM node back to its block with
   * closest(BLOCK_SELECTOR) + node.id.slice( "block-".length ), so a preview
   * root needs both data-block and id="block-<clientId>" to be selectable on
   * its own instead of falling back to the outermost menu block. */
  function blockDomProps(clientId) {
    return clientId ? { id: 'block-' + clientId, 'data-block': clientId } : {};
  }

  /* data-block + id let Gutenberg map this element back to its block, so a
   * click selects the menu item (or panel block) instead of the whole menu. */
  function navItemPreview(a, orientation, inner, isActive, clientId) {
    var type = a.submenuType || 'none';
    var hasPanel = type !== 'none';
    var label = a.label || '';
    var url = a.url || '#';
    var trigger = a.trigger === 'click' ? 'click' : 'hover';
    var vertical = orientation === 'vertical';
    var link;

    if (vertical) {
      var left = e(
        'div',
        { className: 'poly-vertical-link-left' },
        e('span', { className: 'poly-vertical-link-title' }, label),
        e('span', { className: 'poly-vertical-link-badge' }, type)
      );
      link = hasPanel
        ? e('button', { type: 'button', className: 'poly-vertical-link' }, left, icon('chevron-right', 15))
        : e('a', { href: url, className: 'poly-vertical-link' }, left);
    } else {
      link = hasPanel
        ? e(
          'button',
          { type: 'button', className: 'poly-nav-link', 'data-action': 'nav-toggle' },
          e('span', null, label),
          icon('chevron-down', 14, 'poly-nav-chevron')
        )
        : e('a', { href: url, className: 'poly-nav-link' }, e('span', null, label));
    }

    return e(
      'div',
      Object.assign(
        {
          className: (vertical
            ? 'poly-vertical-item-wrap'
            : 'poly-nav-item-wrap' + ((type === 'mega' || type === 'half-mega') ? ' poly-nav-item-wrap--mega' : ''))
            // style.css already styles .is-selected/.is-expanded the way the
            // frontend marks its active item — reuse it in the editor.
            + (isActive ? ' is-selected is-active' : ''),
          'data-item-id': a.id || '',
          'data-trigger': trigger
        },
        blockDomProps(clientId)
      ),
      link,
      inner
    );
  }

  function panelItemPreview(a, inner, clientId) {
    var role = a.role || 'link';
    if (role === 'column') {
      return e(
        'div',
        Object.assign(
          { className: 'poly-submenu-column' + (a.isHighlightedCard ? ' is-promo-card' : '') },
          blockDomProps(clientId)
        ),
        e('div', { className: 'poly-column-blocks' }, inner)
      );
    }

    var type = a.contentType || 'link';
    var title = a.label || '';
    var description = a.description || '';
    var body;

    switch (type) {
      case 'heading':
        body = e(
          'div',
          { className: 'gb-block-heading' },
          e('h4', { className: 'gb-heading-text' + (parseInt(a.level, 10) === 3 ? ' gb-heading-text--lg' : '') }, title)
        );
        break;

      case 'paragraph':
        body = e('p', { className: 'gb-block-paragraph' }, description || title);
        break;

      case 'buttons':
        body = e(
          'div',
          { className: 'gb-block-buttons' },
          e(
            'button',
            { type: 'button', className: 'gb-cta-btn gb-cta-btn--' + (a.buttonVariant === 'outline' ? 'outline' : 'primary') },
            e('span', null, a.buttonLabel || __('Xem thêm'))
          )
        );
        break;

      case 'search':
        body = e(
          'div',
          { className: 'gb-block-search' },
          icon('search', 14, 'gb-search-icon'),
          e('input', { type: 'text', className: 'gb-search-input', placeholder: a.placeholder || __('Tìm kiếm...'), readOnly: true })
        );
        break;

      case 'image':
        body = e(
          'div',
          { className: 'gb-block-image' },
          e(
            'div',
            { className: 'gb-image-frame aspect-' + String(a.imageAspect || '16:9').replace(':', '-') },
            e('div', { className: 'media-artwork' }, e('span', null, title || __('Hình ảnh')))
          ),
          e(
            'div',
            { className: 'gb-image-body' },
            e('div', { className: 'gb-image-title' }, title),
            a.imageCaption ? e('p', { className: 'gb-image-caption' }, a.imageCaption) : null
          )
        );
        break;

      case 'link':
      default:
        body = e(
          'a',
          { href: a.url || '#', className: 'gb-block-nav-link' },
          e(
            'div',
            { className: 'gb-nav-link-top' },
            e('span', { className: 'gb-nav-link-title' }, title),
            a.badgeText
              ? e('span', { className: 'gb-nav-link-pro-tag' }, a.badgeText)
              : (description === '' ? icon('arrow-right', 13, 'gb-nav-link-arrow') : null)
          ),
          description === '' ? null : e('p', { className: 'gb-nav-link-desc' }, description)
        );
    }

    return e('div', Object.assign({ className: 'gb-core-block-wrapper' }, blockDomProps(clientId)), body, inner);
  }

  /* ---------------------------------------------------------------------- */
  /* Root                                                                    */
  /* ---------------------------------------------------------------------- */

  var OUR_BLOCKS = [MENU_BUILDER, MENU_WRAPPER, MENU_ITEM, MEGA_GRID, DROPDOWN];

  /* Recover core/missing blocks that an older cached editor script created. */
  function repairMissingBlocks(clientId) {
    ensureBlockTypes();
    var store = data.select('core/block-editor');
    var root = store && store.getBlock ? store.getBlock(clientId) : null;
    if (!root) {
      return;
    }

    var replacements = [];
    (function walk(block) {
      (block.innerBlocks || []).forEach(function (child) {
        if (child.name === 'core/missing' && OUR_BLOCKS.indexOf(child.attributes.originalName) !== -1) {
          replacements.push({
            clientId: child.clientId,
            originalName: child.attributes.originalName,
            content: child.attributes.originalContent || ''
          });
        } else {
          walk(child);
        }
      });
    })(root);

    replacements.forEach(function (item) {
      var parsed = item.content ? blocks.parse(item.content) : [];
      var replacement = parsed.length ? parsed[0] : blocks.createBlock(item.originalName, {}, []);
      if (replacement.name !== 'core/missing') {
        data.dispatch('core/block-editor').replaceBlock(item.clientId, replacement);
      }
    });
  }

  function BuilderEdit(props) {
    var a = props.attributes || {};
    useEffect(function () { repairMissingBlocks(props.clientId); }, [props.clientId]);

    var vertical = a.orientation === 'vertical';
    var layout = a.layout || 'header';
    var transform = a.mobileTransform || 'drawer-accordion';
    var innerProps = editor.useInnerBlocksProps(
      {
        className: vertical ? 'poly-menu-root-inner' : 'poly-header-container',
        style: !vertical && a.widescreenMaxWidth
          ? { maxWidth: a.widescreenMaxWidth, marginInline: 'auto' }
          : undefined
      },
      {
        template: [[MENU_WRAPPER, {}]],
        templateLock: false,
        renderAppender: editor.InnerBlocks.ButtonBlockAppender
      }
    );

    var innerElement;
    if (vertical) {
      innerElement = e(
        Fragment,
        null,
        brandPreview(a),
        e('div', { className: 'poly-vertical-kicker' }, 'VERTICAL NAVIGATION (' + (a.verticalExpandMode || 'flyout-right') + ')'),
        e('div', innerProps)
      );
    } else {
      var kids = innerProps.children
        ? (Array.isArray(innerProps.children) ? innerProps.children : [innerProps.children])
        : [];
      innerElement = e(
        'div',
        Object.assign({}, innerProps, {
          children: [brandPreview(a)].concat(kids, [
            searchPreview(a, layout),
            e('div', { className: 'poly-header-actions' }, actionsPreview(a))
          ])
        })
      );
    }

    var shell = vertical
      ? e(
        'aside',
        { className: 'poly-vertical-sidebar', style: { width: Math.max(200, parseInt(a.verticalWidth, 10) || 300) } },
        innerElement
      )
      : e('header', { className: 'poly-site-header poly-site-header--' + layout }, innerElement);

    var legacyToolbar = null;
    if (a.schema && Array.isArray(a.schema.items) && a.schema.items.length) {
      legacyToolbar = e(
        editor.BlockControls,
        null,
        e(
          ui.ToolbarGroup,
          null,
          e(
            ui.ToolbarButton,
            {
              title: __('Convert schema sang nested blocks'),
              isPrimary: true,
              onClick: function () {
                var next = schemaToBlocks(a.schema)[0];
                if (a.anchor) {
                  next.attributes.anchor = a.anchor;
                }
                if (a.className) {
                  next.attributes.className = a.className;
                }
                data.dispatch('core/block-editor').replaceBlock(props.clientId, next);
              }
            },
            __('Convert Schema')
          )
        )
      );
    }

    return e(
      Fragment,
      null,
      legacyToolbar,
      e(
        editor.InspectorControls,
        null,
        body(__('Tổng quan Menu Builder'), [
          field(__('Tên menu'), a.menuTitle, function (v) { patch(props, 'menuTitle', v); }),
          field(__('Tên thương hiệu'), a.brandName, function (v) { patch(props, 'brandName', v); }),
          field(__('URL logo'), a.brandLogo, function (v) { patch(props, 'brandLogo', v); }),
          field(__('URL thương hiệu'), a.brandUrl, function (v) { patch(props, 'brandUrl', v); }),
          select(__('Chế độ thương hiệu'), a.brandMode || 'text', [
            { label: 'Site title', value: 'site-title' },
            { label: 'Logo', value: 'logo' },
            { label: 'Text + icon', value: 'text' }
          ], function (v) { patch(props, 'brandMode', v); }),
          toggle(__('Hiện thương hiệu'), a.showBrand, function (v) { patch(props, 'showBrand', v); }),
          select(__('Hướng menu'), a.orientation || 'horizontal', [
            { label: __('Ngang (header)'), value: 'horizontal' },
            { label: __('Dọc (sidebar)'), value: 'vertical' }
          ], function (v) { patch(props, 'orientation', v); }),
          a.orientation === 'vertical' ? number(__('Chiều rộng sidebar'), a.verticalWidth, function (v) { patch(props, 'verticalWidth', v); }) : null,
          a.orientation === 'vertical' ? select(__('Cách mở submenu'), a.verticalExpandMode || 'flyout-right', [
            { label: __('Flyout bên phải'), value: 'flyout-right' },
            { label: __('Accordion inline'), value: 'accordion-inline' }
          ], function (v) { patch(props, 'verticalExpandMode', v); }) : null,
          select(__('Biến đổi mobile'), transform, [
            { label: 'Drawer accordion', value: 'drawer-accordion' },
            { label: 'Push-in trái', value: 'push-in-left' },
            { label: 'Push-in phải', value: 'push-in-right' },
            { label: 'Slide drilldown', value: 'slide-drilldown' },
            { label: 'Fullscreen grid', value: 'fullscreen-grid' }
          ], function (v) { patch(props, 'mobileTransform', v); }),
          number(__('Khoảng cách menu (px)'), a.gapPx, function (v) { patch(props, 'gapPx', v); }),
          number(__('Chiều rộng tối đa (px)'), a.widescreenMaxWidth, function (v) { patch(props, 'widescreenMaxWidth', v); }),
          toggle(__('Header cố định'), a.stickyHeader, function (v) { patch(props, 'stickyHeader', v); }),
          toggle(__('Hiện tìm kiếm'), a.showSearch, function (v) { patch(props, 'showSearch', v); }),
          a.showSearch ? field(__('Gợi ý tìm kiếm'), a.searchPlaceholder, function (v) { patch(props, 'searchPlaceholder', v); }) : null
        ]),
        body(__('Hành động header'), [
          toggle(__('Hiện CTA'), a.showCta, function (v) { patch(props, 'showCta', v); }),
          field(__('Nhãn CTA'), a.ctaLabel, function (v) { patch(props, 'ctaLabel', v); }),
          field(__('URL CTA'), a.ctaUrl, function (v) { patch(props, 'ctaUrl', v); }),
          toggle(__('Hiện đăng nhập'), a.showLogin, function (v) { patch(props, 'showLogin', v); }),
          field(__('Nhãn nút mobile'), a.mobileToggleLabel, function (v) { patch(props, 'mobileToggleLabel', v); })
        ], false)
      ),
      e(
        'div',
        editor.useBlockProps({
          // useBlockProps already merges the block's custom className
          // attribute (e.g. "site-mega-menu site-mega-menu--full-header"),
          // so the root matches the frontend class list 1:1.
          className: 'jankx-menu-editor poly-frontend poly-frontend--' + (vertical ? 'vertical' : 'horizontal')
            + (a.stickyHeader ? ' poly-frontend--sticky' : ''),
          'data-poly-menu': true,
          'data-orientation': vertical ? 'vertical' : 'horizontal',
          'data-transform': transform,
          id: a.anchor || undefined
        }),
        shell
      )
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Wrapper                                                                 */
  /* ---------------------------------------------------------------------- */

  function WrapperEdit(props) {
    var a = props.attributes || {};
    var context = props.context || {};
    var vertical = context['jankx/menuOrientation'] === 'vertical';
    var gap = context['jankx/menuGap'] !== undefined
      ? Math.max(0, parseInt(context['jankx/menuGap'], 10) || 0)
      : 24;

    var innerProps = editor.useInnerBlocksProps(
      Object.assign(
        {
          className: vertical ? 'poly-vertical-nav' : 'poly-primary-nav',
          style: { gap: gap + 'px' },
          'aria-label': a.label || __('Menu chính')
        },
        blockDomProps(props.clientId)
      ),
      {
        template: [
          [MENU_ITEM, { label: __('Mục 1') }],
          [MENU_ITEM, { label: __('Mục 2'), submenuType: 'dropdown' }]
        ],
        templateLock: false,
        renderAppender: editor.InnerBlocks.ButtonBlockAppender
      }
    );

    return e(
      Fragment,
      null,
      e(
        editor.InspectorControls,
        null,
        body(__('Menu Wrapper'), [
          field(__('Nhãn điều hướng (aria-label)'), a.label, function (v) { patch(props, 'label', v); })
        ])
      ),
      e('nav', innerProps)
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Menu item                                                               */
  /* ---------------------------------------------------------------------- */

  function insertPanel(props, name) {
    var existing = data.select('core/block-editor').getBlocks(props.clientId) || [];
    var found = existing.some(function (block) {
      return block.name === MEGA_GRID || block.name === DROPDOWN;
    });
    if (found) {
      return;
    }
    data.dispatch('core/block-editor').insertBlocks(
      blocks.createBlock(name),
      undefined,
      props.clientId
    );
  }

  function MenuItemEdit(props) {
    var a = props.attributes || {};
    var context = props.context || {};
    var inPanel = !!context['jankx/menuParent'];
    var isColumn = a.role === 'column';
    var type = a.submenuType || 'none';

    /* Frontend opens a panel when its item is active (view.js). In the editor
     * that means "the item itself or one of its inner blocks is selected" —
     * the panel then stays open while the user edits its content. Hovering the
     * item opens it too (see src/editor.css). */
    var isActive = data.useSelect(function (select) {
      var store = typeof select === 'function' ? select('core/block-editor') : null;
      return !!store && (
        typeof store.isSelected === 'function' && store.isSelected(props.clientId) ||
        typeof store.hasSelectedInnerBlock === 'function' && store.hasSelectedInnerBlock(props.clientId, true)
      );
    }, [props.clientId]);

    useEffect(
      function () {
        if (inPanel || type === 'none') {
          return;
        }
        var desired = type === 'dropdown' ? DROPDOWN : MEGA_GRID;
        var existing = data.select('core/block-editor').getBlocks(props.clientId) || [];
        var has_panel = existing.some(function (block) {
          return block.name === MEGA_GRID || block.name === DROPDOWN;
        });
        if (!has_panel) {
          data.dispatch('core/block-editor').insertBlocks(
            blocks.createBlock(desired),
            undefined,
            props.clientId
          );
        }
      },
      [type, inPanel]
    );

    var innerProps = editor.useInnerBlocksProps(
      { className: 'poly-menu-item-inner' },
      {
        templateLock: false,
        renderAppender: editor.InnerBlocks.ButtonBlockAppender
      }
    );
    var inner = e('div', innerProps);

    var inspectorChildren = [];

    if (inPanel) {
      inspectorChildren.push(
        select(__('Vai trò'), a.role || 'link', [
          { label: __('Liên kết / nội dung'), value: 'link' },
          { label: __('Cột (mega menu)'), value: 'column' }
        ], function (v) { patch(props, 'role', v); })
      );
      if (!isColumn) {
        inspectorChildren.push(
          select(__('Loại nội dung'), a.contentType || 'link', [
            { label: __('Liên kết'), value: 'link' },
            { label: __('Tiêu đề'), value: 'heading' },
            { label: __('Đoạn văn'), value: 'paragraph' },
            { label: __('Nút bấm'), value: 'buttons' },
            { label: __('Tìm kiếm'), value: 'search' },
            { label: __('Hình ảnh'), value: 'image' }
          ], function (v) { patch(props, 'contentType', v); })
        );
      }
      inspectorChildren.push(field(__('Tiêu đề / nhãn'), a.label, function (v) { patch(props, 'label', v); }));
      if (a.contentType === 'paragraph' || a.contentType === 'link') {
        inspectorChildren.push(textarea(__('Mô tả'), a.description, function (v) { patch(props, 'description', v); }));
      }
      if (a.contentType === 'link') {
        inspectorChildren.push(field(__('URL'), a.url, function (v) { patch(props, 'url', v); }));
        inspectorChildren.push(field(__('Badge'), a.badgeText, function (v) { patch(props, 'badgeText', v); }));
      }
      if (a.contentType === 'heading') {
        inspectorChildren.push(number(__('Cấp tiêu đề'), a.level, function (v) { patch(props, 'level', v); }));
      }
      if (a.contentType === 'buttons') {
        inspectorChildren.push(field(__('Nhãn nút'), a.buttonLabel, function (v) { patch(props, 'buttonLabel', v); }));
        inspectorChildren.push(select(__('Kiểu nút'), a.buttonVariant || 'primary', [
          { label: 'Primary', value: 'primary' },
          { label: 'Outline', value: 'outline' }
        ], function (v) { patch(props, 'buttonVariant', v); }));
      }
      if (a.contentType === 'search') {
        inspectorChildren.push(field(__('Gợi ý tìm kiếm'), a.placeholder, function (v) { patch(props, 'placeholder', v); }));
      }
      if (a.contentType === 'image') {
        inspectorChildren.push(field(__('Chú thích ảnh'), a.imageCaption, function (v) { patch(props, 'imageCaption', v); }));
        inspectorChildren.push(field(__('Tỷ lệ ảnh'), a.imageAspect, function (v) { patch(props, 'imageAspect', v); }));
      }
      inspectorChildren.push(toggle(__('Cột nổi bật'), a.isHighlightedCard, function (v) { patch(props, 'isHighlightedCard', v); }));
    } else {
      inspectorChildren.push(field(__('Nhãn hiển thị'), a.label, function (v) { patch(props, 'label', v); }));
      inspectorChildren.push(field(__('URL đích'), a.url, function (v) { patch(props, 'url', v); }));
      inspectorChildren.push(select(__('Kiểu submenu'), type, [
        { label: __('Không có submenu'), value: 'none' },
        { label: 'Mega Menu', value: 'mega' },
        { label: 'Half Mega', value: 'half-mega' },
        { label: 'Dropdown', value: 'dropdown' },
        { label: 'Flyout', value: 'flyout' }
      ], function (v) { patch(props, 'submenuType', v); }));
      inspectorChildren.push(select(__('Kích hoạt'), a.trigger || 'hover', [
        { label: __('Hover'), value: 'hover' },
        { label: __('Click'), value: 'click' }
      ], function (v) { patch(props, 'trigger', v); }));
    }

    var toolbar = null;
    if (!inPanel) {
      toolbar = e(
        editor.BlockControls,
        null,
        e(
          ui.ToolbarGroup,
          null,
          e(ui.ToolbarButton, {
            title: __('Chèn Mega Menu Grid'),
            isActive: false,
            onClick: function () { insertPanel(props, MEGA_GRID); }
          }, __('Mega Grid')),
          e(ui.ToolbarButton, {
            title: __('Chèn Dropdown Menu'),
            isActive: false,
            onClick: function () { insertPanel(props, DROPDOWN); }
          }, __('Dropdown'))
        )
      );
    }

    var preview = inPanel
      ? panelItemPreview(a, inner, props.clientId)
      : navItemPreview(a, context['jankx/menuOrientation'] === 'vertical' ? 'vertical' : 'horizontal', inner, isActive, props.clientId);

    return e(
      Fragment,
      null,
      toolbar,
      e(editor.InspectorControls, null, body(__('Menu Item'), inspectorChildren)),
      preview
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Panels                                                                  */
  /* ---------------------------------------------------------------------- */

  function panelModifier(context, fallback) {
    var parentType = context && context['jankx/menuType'];
    if (parentType === 'half-mega') {
      return 'poly-submenu--half-mega';
    }
    if (parentType === 'flyout') {
      return 'poly-submenu--flyout';
    }
    return fallback;
  }

  function MegaGridEdit(props) {
    var a = props.attributes || {};
    var columns = Math.max(1, parseInt(a.columnsCount, 10) || 1);
    var layout = a.layoutMode || 'grid';
    var innerProps = editor.useInnerBlocksProps(
      {
        className: 'poly-submenu-grid',
        style: { gridTemplateColumns: layout === 'list' ? '1fr' : 'repeat(' + columns + ', minmax(0, 1fr))' }
      },
      {
        template: [[MENU_ITEM, { role: 'column', label: 'CỘT 1' }]],
        templateLock: false,
        renderAppender: editor.InnerBlocks.ButtonBlockAppender
      }
    );

    var footer = a.featuredNote
      ? e(
        'div',
        { className: 'poly-submenu-footer' },
        e('span', { className: 'poly-submenu-footer-note' }, a.featuredNote),
        e('span', { className: 'poly-submenu-footer-meta' }, 'MEGA · ' + columns + ' cột')
      )
      : null;

    return e(
      Fragment,
      null,
      e(
        editor.InspectorControls,
        null,
        body(__('Mega Menu Grid'), [
          number(__('Số cột'), a.columnsCount, function (v) { patch(props, 'columnsCount', Math.max(1, v)); }),
          select(__('Bố cục'), layout, [
            { label: __('Grid cột'), value: 'grid' },
            { label: __('Danh sách'), value: 'list' }
          ], function (v) { patch(props, 'layoutMode', v); }),
          field(__('Ghi chú dưới panel'), a.featuredNote, function (v) { patch(props, 'featuredNote', v); })
        ])
      ),
      e(
        'div',
        Object.assign(
          {
            className: 'poly-submenu ' + panelModifier(props.context, 'poly-submenu--mega')
              + ' anchor-item layout-' + layout
          },
          blockDomProps(props.clientId)
        ),
        e('div', innerProps),
        footer
      )
    );
  }

  function DropdownEdit(props) {
    var a = props.attributes || {};
    var layout = a.layoutMode || 'list';
    var innerProps = editor.useInnerBlocksProps(
      { className: 'poly-submenu-grid', style: { gridTemplateColumns: '1fr' } },
      {
        template: [
          [MENU_ITEM, { label: __('Liên kết 1') }],
          [MENU_ITEM, { label: __('Liên kết 2') }]
        ],
        templateLock: false,
        renderAppender: editor.InnerBlocks.ButtonBlockAppender
      }
    );

    return e(
      Fragment,
      null,
      e(
        editor.InspectorControls,
        null,
        body(__('Dropdown Menu'), [
          field(__('Ghi chú'), a.featuredNote, function (v) { patch(props, 'featuredNote', v); }),
          select(__('Căn panel'), a.align || 'left', [
            { label: __('Trái'), value: 'left' },
            { label: __('Phải'), value: 'right' }
          ], function (v) { patch(props, 'align', v); })
        ])
      ),
      e(
        'div',
        Object.assign(
          {
            className: 'poly-submenu ' + panelModifier(props.context, 'poly-submenu--dropdown')
              + ' anchor-item layout-' + layout
          },
          blockDomProps(props.clientId)
        ),
        e('div', innerProps)
      )
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Legacy schema -> nested blocks                                          */
  /* ---------------------------------------------------------------------- */

  function contentBlockToItem(block) {
    var name = (String(block && block.blockName) || '').replace('core/', '');
    var att = (block && block.attributes) || {};
    var common = {
      id: String(block && block.id || ''),
      label: String(att.title || ''),
      description: String(att.description || ''),
      url: String(att.url || '#')
    };

    switch (name) {
      case 'heading':
        return [MENU_ITEM, Object.assign({}, common, { contentType: 'heading', level: parseInt(att.level, 10) || 4 })];
      case 'paragraph':
        return [MENU_ITEM, Object.assign({}, common, { contentType: 'paragraph' })];
      case 'buttons':
        return [MENU_ITEM, Object.assign({}, common, { contentType: 'buttons', buttonLabel: String(att.buttonLabel || 'Xem thêm'), buttonVariant: String(att.buttonVariant || 'primary') })];
      case 'search':
        return [MENU_ITEM, Object.assign({}, common, { contentType: 'search', placeholder: String(att.placeholder || 'Tìm kiếm...') })];
      case 'image':
        return [MENU_ITEM, Object.assign({}, common, { contentType: 'image', imageCaption: String(att.imageCaption || ''), imageAspect: String(att.imageAspect || '16:9'), imageTheme: String(att.imageTheme || '') })];
      case 'navigation-link':
      default:
        return [MENU_ITEM, Object.assign({}, common, { contentType: 'link', badgeText: String(att.badgeText || '') })];
    }
  }

  function makeBlock(tuple) {
    if (!Array.isArray(tuple)) {
      return tuple;
    }
    var children = (tuple[2] || []).map(makeBlock);
    return blocks.createBlock(tuple[0], tuple[1] || {}, children);
  }

  function schemaToBlocks(schema) {
    ensureBlockTypes();
    var attrs = (schema && schema.attributes) || {};
    var items = (schema && Array.isArray(schema.items)) ? schema.items : [];
    var itemBlocks = [];

    items.forEach(function (item) {
      var type = String(item.submenuType || 'none');
      var panelName = type === 'dropdown' ? DROPDOWN : MEGA_GRID;
      var children = [];
      var columns = Array.isArray(item.columns) ? item.columns : [];

      if (type !== 'none') {
        if (type === 'dropdown') {
          columns.forEach(function (col) {
            (col.blocks || []).forEach(function (blk) {
              children.push(contentBlockToItem(blk));
            });
          });
        } else {
          columns.forEach(function (col) {
            var columnChildren = (col.blocks || []).map(contentBlockToItem);
            children.push([
              MENU_ITEM,
              {
                id: String(col.id || ''),
                label: String(col.title || 'CỘT'),
                role: 'column',
                isHighlightedCard: !!col.isHighlightedCard,
                contentType: 'link'
              },
              columnChildren
            ]);
          });
        }

        itemBlocks.push([
          MENU_ITEM,
          {
            id: String(item.id || ''),
            label: String(item.label || ''),
            url: String(item.url || '#'),
            submenuType: type,
            trigger: String(item.trigger || 'hover'),
            widthPreset: String(item.widthPreset || 'auto'),
            layoutMode: String(item.layoutMode || 'grid'),
            columnsCount: parseInt(item.columnsCount, 10) || columns.length || 1
          },
          [[panelName, { columnsCount: parseInt(item.columnsCount, 10) || columns.length || 1, layoutMode: String(item.layoutMode || 'grid'), widthPreset: String(item.widthPreset || 'auto') }, children]]
        ]);
        return;
      }

      itemBlocks.push([MENU_ITEM, {
        id: String(item.id || ''),
        label: String(item.label || ''),
        url: String(item.url || '#'),
        submenuType: 'none',
        trigger: String(item.trigger || 'hover')
      }]);
    });

    var builderAttrs = {};
    Object.keys(attrs).forEach(function (key) {
      builderAttrs[key] = attrs[key];
    });

    return [[MENU_BUILDER, builderAttrs, [[MENU_WRAPPER, { label: String(attrs.menuTitle || 'Menu chính') }, itemBlocks]]]].map(makeBlock);
  }

  function ensureBlockTypes() {
    [
      [MENU_BUILDER, { edit: BuilderEdit, save: function () { return e(editor.InnerBlocks.Content); } }],
      [MENU_WRAPPER, { edit: WrapperEdit, save: function () { return e(editor.InnerBlocks.Content); } }],
      [MENU_ITEM, { edit: MenuItemEdit, save: function () { return e(editor.InnerBlocks.Content); } }],
      [MEGA_GRID, { edit: MegaGridEdit, save: function () { return e(editor.InnerBlocks.Content); } }],
      [DROPDOWN, { edit: DropdownEdit, save: function () { return e(editor.InnerBlocks.Content); } }]
    ].forEach(function (pair) {
      if (!blocks.getBlockType(pair[0])) {
        blocks.registerBlockType(pair[0], pair[1]);
      }
    });
  }

  window.JankxMenuNested = {
    schemaToBlocks: schemaToBlocks,
    ensureBlockTypes: ensureBlockTypes
  };

  /* ---------------------------------------------------------------------- */
  /* Register                                                                */
  /* ---------------------------------------------------------------------- */

  ensureBlockTypes();
})();
