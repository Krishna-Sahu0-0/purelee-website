(function () {
  'use strict';

  var stage;
  var slides = [];
  var tabs = [];
  var activeIndex = 0;
  var fullImage;
  var touchStart;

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

    fullImage.href = slides[activeIndex].querySelector('img').src;
    fullImage.setAttribute('aria-label', 'Open full ' + tabs[activeIndex].textContent + ' image in a new tab');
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

    goToSlide(activeIndex + (deltaX < 0 ? 1 : -1));
  }

  function initializeHero() {
    stage = document.querySelector('[data-pl-hero-stage]');
    if (!stage) {
      return;
    }

    slides = Array.prototype.slice.call(stage.querySelectorAll('[data-pl-hero-slide]'));
    tabs = Array.prototype.slice.call(stage.querySelectorAll('[data-pl-hero-tab]'));
    fullImage = stage.querySelector('.pl-hero-full');
    if (!fullImage || !slides.length || slides.length !== tabs.length) {
      return;
    }

    tabs.forEach(function (tab, index) {
      tab.addEventListener('click', function () {
        goToSlide(index);
      });
      tab.addEventListener('keydown', function (event) {
        var destinations = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
        if (event.altKey || event.ctrlKey || event.metaKey || !Number.isInteger(destinations[event.key])) return;
        event.preventDefault();
        goToSlide(destinations[event.key]);
        tabs[activeIndex].focus();
      });
    });

    stage.addEventListener('touchstart', handleTouchStart, { passive: true });
    stage.addEventListener('touchend', handleTouchEnd, { passive: true });
    stage.addEventListener('touchcancel', function () {
      touchStart = undefined;
    }, { passive: true });

    goToSlide(0);
  }

  window.PureLeeHero = {
    goToSlide: goToSlide,
    nextSlide: function () {
      goToSlide(activeIndex + 1);
    },
    prevSlide: function () {
      goToSlide(activeIndex - 1);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeHero);
  } else {
    initializeHero();
  }
}());
