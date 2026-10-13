package com.cairakuzey.gallopx;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Exposes the build-type AdMob config (release = real ids, debug = Google test ids) to JS. */
@CapacitorPlugin(name = "GallopXAdConfig")
public class AdConfigPlugin extends Plugin {
    @PluginMethod
    public void get(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("bannerId", getContext().getString(R.string.admob_banner_id));
        ret.put("interstitialId", getContext().getString(R.string.admob_interstitial_id));
        ret.put("isTesting", getContext().getResources().getBoolean(R.bool.admob_is_testing));
        call.resolve(ret);
    }
}
