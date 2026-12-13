package org.dolui.renewal44.gfxprobe;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import java.io.*;
public final class ProbeActivity extends Activity {
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  WebView view = new WebView(this);
  view.getSettings().setJavaScriptEnabled(true);
  view.getSettings().setAllowFileAccess(false);
  view.getSettings().setAllowContentAccess(false);
  view.getSettings().setBlockNetworkLoads(true);
  WebView.setWebContentsDebuggingEnabled(true);
  view.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
  });
  setContentView(view);
  try (InputStream in=getAssets().open("index.html"); ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
   byte[] buffer=new byte[8192];
   int n;
   while ((n=in.read(buffer))!=-1) bytes.write(buffer,0,n);
   view.loadDataWithBaseURL("https://gfx44.invalid/?paused",bytes.toString("UTF-8"),"text/html","UTF-8",null);
  }catch(IOException e){throw new IllegalStateException(e);}
 }
}
