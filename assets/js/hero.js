(function () {
  'use strict';

  var stage;
  var slides = [];
  var tabs = [];
  var activeIndex = 0;
  var isVisible = false;
  var pointerPaused = false;
  var focusPaused = false;
  var reducedMotion = false;
  var timerId;
  var visibilityObserver;
  var mediaQuery;
  var touchStart;

  function canAutoAdvance() {
    return isVisible && !pointerPaused && !focusPaused && !reducedMotion;
  }

  function stopAutoAdvance() {
    window.clearTimeout(timerId);
    timerId = undefined;
    if (stage) {
      stage.classList.remove('is-playing');
    }
  }

  function scheduleAutoAdvance() {
    stopAutoAdvance();
    if (!canAutoAdvance()) {
      return;
    }

    stage.classList.add('is-playing');
    timerId = window.setTimeout(function () {
      timerId = undefined;
      goToSlide(activeIndex + 1);
    }, 6500);
  }

  function goToSlide(index) {
    if (!slides.length || !Number.isFinite(Number(index))) {
      return;
    }

    activeIndex = (Math.trunc(Number(index)) % slides.length + slides.length) % slides.length;
    slides.forEach(function (slide, slideIndex) {
      var isActive = slideIndex === activeIndex;
      slide.classList.toggle('is-active', isActive);
      slide.setAttribute('aria-hidden', String(!isActive));
    });

    tabs.forEach(function (tab, tabIndex) {
      var isActive = tabIndex === activeIndex;
      tab.setAttribute('aria-selected', String(isActive));
      tab.setAttribute('tabindex', isActive ? '0' : '-1');
      tab.classList.toggle('is-active', isActive);
    });

    scheduleAutoAdvance();
  }

  function moveSlide(direction, shouldFocus) {
    var nextIndex = (activeIndex + direction + slides.length) % slides.length;
    goToSlide(nextIndex);
    if (shouldFocus && tabs[nextIndex]) {
      tabs[nextIndex].focus();
    }
  }

  function handleTouchStart(event) {
    if (!event.changedTouches || event.changedTouches.length !== 1) {
      touchStart = undefined;
      return;
    }

    var touch = event.changedTouches[0];
    touchStart = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(event) {
    if (!touchStart || !event.changedTouches || event.changedTouches.length !== 1) {
      touchStart = undefined;
      return;
    }

    var touch = event.changedTouches[0];
    var deltaX = touch.clientX - touchStart.x;
    var deltaY = touch.clientY - touchStart.y;
    touchStart = undefined;

    if (Math.abs(deltaX) < 40 || Math.abs(deltaX) <= Math.abs(deltaY)) {
      return;
    }

    moveSlide(deltaX < 0 ? 1 : -1, false);
  }

  function handleMotionPreferenceChange(event) {
    reducedMotion = event.matches;
    scheduleAutoAdvance();
  }

  function initializeHero() {
    stage = document.querySelector('[data-pl-hero-stage]');
    if (!stage) {
      return;
    }

    slides = Array.prototype.slice.call(stage.querySelectorAll('[data-pl-hero-slide]'));
    tabs = Array.prototype.slice.call(stage.querySelectorAll('[data-pl-hero-tab]'));
    if (!slides.length || slides.length !== tabs.length) {
      return;
    }

    mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion = mediaQuery.matches;

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleMotionPreferenceChange);
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleMotionPreferenceChange);
    }

    tabs.forEach(function (tab, index) {
      tab.addEventListener('click', function () {
        goToSlide(index);
      });
      tab.addEventListener('keydown', function (event) {
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          moveSlide(1, true);
        } else if (event.key === 'ArrowLeft') {
          event.preventDefault();
          moveSlide(-1, true);
        }
      });
    });

    stage.addEventListener('pointerenter', function () {
      pointerPaused = true;
      stopAutoAdvance();
    });
    stage.addEventListener('pointerleave', function () {
      pointerPaused = false;
      scheduleAutoAdvance();
    });
    stage.addEventListener('focusin', function () {
      focusPaused = true;
      stopAutoAdvance();
    });
    stage.addEventListener('focusout', function (event) {
      if (!stage.contains(event.relatedTarget)) {
        focusPaused = false;
        scheduleAutoAdvance();
      }
    });
    stage.addEventListener('touchstart', handleTouchStart, { passive: true });
    stage.addEventListener('touchend', handleTouchEnd, { passive: true });
    stage.addEventListener('touchcancel', function () {
      touchStart = undefined;
    }, { passive: true });

    goToSlide(0);

    if ('IntersectionObserver' in window) {
      visibilityObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.target !== stage) {
            return;
          }
          isVisible = entry.isIntersecting && entry.intersectionRatio >= 0.2;
          scheduleAutoAdvance();
        });
      }, { threshold: [0, 0.2, 0.5] });
      visibilityObserver.observe(stage);
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopAutoAdvance();
      } else {
        scheduleAutoAdvance();
      }
    });
  }

  window.PureLeeHero = {
    goToSlide: goToSlide,
    nextSlide: function () {
      moveSlide(1, false);
    },
    prevSlide: function () {
      moveSlide(-1, false);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeHero);
  } else {
    initializeHero();
  }
}());
