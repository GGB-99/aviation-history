/* 中国航空发展史 · 交互脚本 */
(function ($) {
    'use strict';

    $(function () {
        var $nav = $('.navbar-aviation');
        var $top = $('#backTop');

        // 导航栏滚动状态
        function onScroll() {
            var top = $(window).scrollTop();
            $nav.toggleClass('scrolled', top > 40);
            if ($top.length) {
                $top.toggleClass('show', top > 600);
            }
        }
        $(window).on('scroll', onScroll);
        onScroll();

        // 返回顶部
        $top.on('click', function (e) {
            e.preventDefault();
            $('html, body').animate({ scrollTop: 0 }, 420);
        });

        // 锚点平滑滚动（补偿固定导航高度）
        $('a[href^="#"]').not('[data-toggle]').on('click', function (e) {
            var href = $(this).attr('href');
            if (!href || href === '#' || href === '#top') {
                if (href === '#top') { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
                return;
            }
            var $target = $(href);
            if (!$target.length) return;
            e.preventDefault();
            var offset = $target.offset().top - 58;
            $('html, body').animate({ scrollTop: offset }, 480);
            if ($('.navbar-collapse').hasClass('in')) {
                $('.navbar-toggle').trigger('click');
            }
        });

        // 滚动显现
        var revealEls = document.querySelectorAll('.reveal');
        if ('IntersectionObserver' in window) {
            var io = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('in');
                        io.unobserve(entry.target);
                    }
                });
            }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
            revealEls.forEach(function (el) { io.observe(el); });
        } else {
            revealEls.forEach(function (el) { el.classList.add('in'); });
        }

        // 截图模式：?shot 时强制显示全部内容，便于静态预览
        var shotMode = /[?&]shot\b/.test(window.location.search);
        if (shotMode) {
            revealEls.forEach(function (el) { el.classList.add('in'); });
        }

        // 数字滚动
        var counted = false;
        function countUp() {
            if (counted) return;
            var $nums = $('[data-count]');
            if (!$nums.length) return;
            var trigger = $nums.first().offset().top;
            if ($(window).scrollTop() + $(window).height() * 0.85 < trigger) return;
            counted = true;
            $nums.each(function () {
                var $el = $(this);
                var target = parseInt($el.attr('data-count'), 10) || 0;
                $({ n: 0 }).animate({ n: target }, {
                    duration: 1100,
                    easing: 'swing',
                    step: function (now) {
                        $el.text(Math.floor(now));
                    },
                    complete: function () {
                        $el.text(target);
                    }
                });
            });
        }
        $(window).on('scroll', countUp);
        if (shotMode) {
            counted = true;
            $('[data-count]').each(function () { $(this).text($(this).attr('data-count')); });
        }
        setTimeout(countUp, 320);
        setTimeout(function () {
            if (counted) return;
            counted = true;
            $('[data-count]').each(function () { $(this).text($(this).attr('data-count')); });
        }, 1800);

        // 筛选（板块页机型 / 大事记）
        $('[data-filter-group]').each(function () {
            var $group = $(this);
            var $chips = $group.find('.chip');
            var target = $group.attr('data-filter-group');
            var $items = $('[data-cat-scope="' + target + '"] [data-cat]');
            $chips.on('click', function () {
                var cat = $(this).attr('data-cat');
                $chips.removeClass('active');
                $(this).addClass('active');
                $items.each(function () {
                    var $item = $(this);
                    var match = cat === 'all' || $item.attr('data-cat') === cat;
                    $item.toggleClass('hidden', !match);
                });
            });
        });

        // 视频加载失败时给出提示
        $('video').each(function () {
            var video = this;
            var $frame = $(video).closest('.video-frame');
            var $tip = $frame.find('.video-tip');
            var original = $tip.html();
            video.addEventListener('error', function () {
                $tip.html('视频文件尚未加入：把 <code>video/</code> 目录中的文件按页面提示命名即可播放。');
            }, true);
            $(video).find('source').on('error', function () {
                $tip.html('视频文件尚未加入：把 <code>video/</code> 目录中的文件按页面提示命名即可播放。');
            });
        });
    });
})(jQuery);
