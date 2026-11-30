/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "terms.html",
    "revision": "7669b8a4d2b9bc56ae413f231cf30e17"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "a58c555dfd7101970cfcc751015c41a1"
  }, {
    "url": "pwa-512x512.png",
    "revision": "b6152b0f451755cf2ad730a1dd39f3cb"
  }, {
    "url": "pwa-192x192.png",
    "revision": "b020d88000fe76e3df0ebcc7d9edfccd"
  }, {
    "url": "privacy.html",
    "revision": "b36d7ba7a1c1156ca1503351b477d4f8"
  }, {
    "url": "index.html",
    "revision": "e4cf6e2a6cf2f7c224a3ec71232b2c7a"
  }, {
    "url": "icon.svg",
    "revision": "4253e9547686da827456eb5a2e38d827"
  }, {
    "url": "favicon.ico",
    "revision": "2d13abf0f711c1dbbd74be9a16899048"
  }, {
    "url": "delete-account.html",
    "revision": "4728103e240df2eb8d77ad08f3d11fb1"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "ba0cac6c54019def7db1b893739cafba"
  }, {
    "url": "src/assets/images/theater_stage_banner_1795947835322.jpg",
    "revision": "2ecb947b80974b10b101a370052ae274"
  }, {
    "url": "src/assets/images/theater_app_emblem_1795947834490.jpg",
    "revision": "696a2c0ee4bb26d370894e9af2223394"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/web-DAOzzKt4.js",
    "revision": null
  }, {
    "url": "assets/index-bU1OHy6h.js",
    "revision": null
  }, {
    "url": "assets/index-DjJbV24m.css",
    "revision": null
  }, {
    "url": "assets/aistudio/Tak_berjudul72_20231208131533_bfe081ee.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "ba0cac6c54019def7db1b893739cafba"
  }, {
    "url": "delete-account.html",
    "revision": "4728103e240df2eb8d77ad08f3d11fb1"
  }, {
    "url": "favicon.ico",
    "revision": "2d13abf0f711c1dbbd74be9a16899048"
  }, {
    "url": "icon.svg",
    "revision": "4253e9547686da827456eb5a2e38d827"
  }, {
    "url": "privacy.html",
    "revision": "b36d7ba7a1c1156ca1503351b477d4f8"
  }, {
    "url": "pwa-192x192.png",
    "revision": "b020d88000fe76e3df0ebcc7d9edfccd"
  }, {
    "url": "pwa-512x512.png",
    "revision": "b6152b0f451755cf2ad730a1dd39f3cb"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "a58c555dfd7101970cfcc751015c41a1"
  }, {
    "url": "terms.html",
    "revision": "7669b8a4d2b9bc56ae413f231cf30e17"
  }, {
    "url": "manifest.webmanifest",
    "revision": "95001836edb65472ccfc8377c3cf94a8"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
