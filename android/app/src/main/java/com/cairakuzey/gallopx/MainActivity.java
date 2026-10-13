package com.cairakuzey.gallopx;

import android.os.Bundle;
import android.webkit.CookieManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AdConfigPlugin.class);
        super.onCreate(savedInstanceState);
        // API (sslip.io) is cross-origin to the app origin; admin session cookie needs 3rd-party cookies.
        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(getBridge().getWebView(), true);
    }
}
