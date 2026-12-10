package in.azulia.seller;

import android.app.Activity;
import androidx.webkit.JavaScriptReplyProxy;
import org.json.JSONObject;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** One-way capabilities: no arbitrary URLs, filesystem paths, SQL, or secret-reading method. */
final class DeviceBridge {
    static final int VERSION=15;
    private final Activity activity;
    private final android.content.Context context;
    private final HeadlessSync.Listener engine;
    private final android.os.Handler main=new android.os.Handler(android.os.Looper.getMainLooper());
    private final DeviceDatabase database;
    private final AmazonSession session;
    private final AdsSession ads;
    private final ProductImages images;
    private final ExecutorService storage=Executors.newSingleThreadExecutor(), network=Executors.newFixedThreadPool(2), media=Executors.newFixedThreadPool(2);
    private volatile boolean closed;
    private final java.util.concurrent.atomic.AtomicBoolean imageQueued=new java.util.concurrent.atomic.AtomicBoolean();
    DeviceBridge(Activity activity,ProductImages images) {this(activity,images,null);}
    DeviceBridge(android.content.Context context,ProductImages images,HeadlessSync.Listener engine) {
        this.context=context;this.activity=context instanceof Activity?(Activity)context:null;this.engine=engine;this.images=images;
        database=new DeviceDatabase(context);session=new AmazonSession(context);ads=new AdsSession(context,session,database);
    }
    void receive(String message,JavaScriptReplyProxy reply) {
        if (closed || message==null || message.length()>64*1024*1024) return;
        try {
            JSONObject request=new JSONObject(message); String id=request.getString("id"),action=request.getString("action");
            if (!id.matches("[a-fA-F0-9-]{36}")) return;
            if (request.getInt("version")!=VERSION) { respond(reply,new JSONObject().put("id",id).put("status",409).put("error","Update the Android app before using this website.")); return; }
            JSONObject payload=request.optJSONObject("payload"); if (payload==null) payload=new JSONObject(); final JSONObject input=payload;
            if (action.equals("session.cancel")) session.cancel();
            ExecutorService executor=action.equals("image.get")?media:action.equals("amazon.request") || action.equals("traffic.request") || action.equals("reviews.submit") || action.equals("session.connect") || action.equals("ads.cycle") || action.equals("ads.entities")?network:storage;
            executor.execute(() -> {
                JSONObject result=new JSONObject();
                try { result.put("id",id).put("result",execute(action,input)); }
                catch (Exception cause) {
                    try {
                        int status=cause instanceof DeviceDatabase.Conflict?409:cause instanceof AmazonSession.ApiError?((AmazonSession.ApiError)cause).status:0;
                        String error=cause instanceof DeviceDatabase.Conflict || cause instanceof AmazonSession.ApiError?cause.getMessage():"Phone operation failed. Saved data is retained; check connection and storage.";
                        result.put("id",id).put("error",error).put("status",status).put("retryAfter",cause instanceof AmazonSession.ApiError?((AmazonSession.ApiError)cause).retryAfter:60);
                    } catch (Exception ignored) { return; }
                }
                respond(reply,result);
            });
        } catch (Exception ignored) { /* Malformed messages never access capabilities or leak raw exceptions. */ }
    }
    private static final class ReviewSubmission {}
    private Object execute(String action,JSONObject input) throws Exception {
        if(engine!=null && !BackgroundCapabilities.allows(action))throw new IllegalArgumentException("Unsupported background capability.");
        switch (action) {
            case "ads.history": return ads.history(input);
            case "ads.entities": return ads.entities(input);
            case "ads.status": return ads.status(input);
            case "ads.import": if(activity instanceof MainActivity){main.post(()->((MainActivity)activity).importAds());return new JSONObject().put("opened",true);}throw new IllegalArgumentException("Open the app to import Ads credentials.");
            case "ads.forget": return ads.forget();
            case "ads.sync": return ads.request(input);
            case "ads.cycle": if(engine!=null&&!LiveSync.networkAllowed(context))return ads.status(input);return ads.cycle(input);
            case "ads.index": return ads.index(input);
            case "ads.chunk": return ads.chunk(input);
            case "ads.accept": return ads.accept(input,true);
            case "ads.reject": return ads.accept(input,false);
            case "session.status": {
                JSONObject status=session.status(); if (status.optBoolean("configured")) BackgroundSync.schedule(context);
                if (!status.isNull("account")) status.put("backgroundStatus",database.retained("background-status:"+status.getString("account")));
                return status;
            }
            case "session.connect": { if(HeadlessSync.busy())throw new IllegalStateException("Wait for the current account sync to finish."); JSONObject status=session.connect(input); BackgroundSync.schedule(context);main.post(()->LiveSync.resume((MainActivity)activity)); return status; }
            case "session.forget": LiveSync.configure((MainActivity)activity,false); BackgroundSync.cancel(context); return session.forget();
            case "session.cancel": return new JSONObject().put("cancelled",true);
            case "ui.theme": ((MainActivity)activity).applySystemTheme(input.optBoolean("dark")); return true;
            case "live.status": case "sync.status": return LiveSync.status(context);
            case "sync.details": {JSONObject safe=LiveSync.validateIntent(input);main.post(()->{HeadlessSync.prioritize(safe);if(safe.optJSONArray("orderIds")!=null&&safe.optJSONArray("orderIds").length()>0)LiveSync.request((MainActivity)activity,safe);});return true;}
            case "sync.request-status": return LiveSync.requestStatus(context,input.getString("requestId"));
            case "sync.request": LiveSync.registerRequest(context,input);main.post(()->LiveSync.request((MainActivity)activity,input));return LiveSync.status(context);
            case "reading.status": return database.readingStatus(input.getString("account"));
            case "engine.ready": if(engine!=null){database.discardUploadStaging();engine.ready();}return true;
            case "engine.phase": if(engine!=null)engine.phase(input);return true;
            case "engine.completed": if(engine!=null)engine.complete(input);return true;
            case "live.configure": activity.runOnUiThread(() -> LiveSync.configure((MainActivity)activity,input.optBoolean("enabled"))); return LiveSync.status(activity);
            case "reviews.notify": {
                if(!session.status().getString("account").equals(input.getString("account")))throw new IllegalArgumentException("Review account mismatch.");
                return new JSONObject().put("delivered",ReviewAlerts.show(context,input));
            }
            case "reviews.submit": {
                if(engine!=null&&!LiveSync.networkAllowed(context))throw new AmazonSession.ApiError(0,"Waiting for an allowed connection.",60);
                String account=session.status().getString("account"),id=input.getString("orderId");
                if(!id.matches("[A-Z0-9]{3}-[0-9]{7}-[0-9]{7}"))throw new IllegalArgumentException("Invalid order.");
                synchronized(ReviewSubmission.class){
                    String key="review-attempt:"+account+":"+id;
                    Object saved=database.retained(key);
                    if(!(saved instanceof JSONObject))throw new IllegalArgumentException("Submission claim missing.");
                    JSONObject claim=(JSONObject)saved;
                    if(!claim.optString("attemptId").equals(input.getString("attemptId"))||!claim.optString("state").equals("prepared"))
                        throw new IllegalArgumentException("Submission already dispatched or not claimed.");
                    if("automatic".equals(claim.optString("source"))){
                        Object configObj=database.retained("reviews-config:"+account);
                        if(configObj instanceof JSONObject && !((JSONObject)configObj).optBoolean("autoEnabled",false))
                            throw new IllegalStateException("Automatic sending was disabled before dispatch.");
                        if(!(configObj instanceof JSONObject))throw new IllegalStateException("Automatic sending is off.");
                        String dailyTime=((JSONObject)configObj).optString("dailyTime","14:53");
                        if(!dailyTime.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]"))dailyTime="14:53";
                        String now=java.time.ZonedDateTime.now(java.time.ZoneId.of("Asia/Kolkata")).format(java.time.format.DateTimeFormatter.ofPattern("HH:mm",java.util.Locale.ROOT));
                        if(now.compareTo(dailyTime)<0)throw new IllegalStateException("Waiting for the daily review request time (IST).");
                    }
                    Object reviewsObj=database.retained("reviews:"+account);
                    if(reviewsObj instanceof JSONObject){
                        JSONObject blocked=((JSONObject)reviewsObj).optJSONObject("blocked");
                        if(blocked!=null && blocked.optBoolean(id,false))
                            throw new IllegalStateException("Replacement chain was excluded before dispatch.");
                    }
                    claim.put("state","dispatched");
                    database.retain(key,claim);
                }
                return session.solicit(id);
            }
            case "traffic.request": {
                if(engine!=null&&!LiveSync.networkAllowed(context))throw new AmazonSession.ApiError(0,"Waiting for an allowed internet connection.",60);
                return session.traffic(input);
            }
            case "amazon.request": {
                String url=input.getString("url");
                if(engine!=null&&!LiveSync.networkAllowed(context))throw new AmazonSession.ApiError(0,"Waiting for an allowed internet connection; saved checkpoints are retained.",60);
                JSONObject response=session.request(url);
                String account=session.status().optString("account");
                OrderAlerts.observe(context,database,account,url,response);
                if(!closed&&imageQueued.compareAndSet(false,true))media.execute(()->{try(DeviceDatabase alerts=new DeviceDatabase(context)){OrderAlerts.images(context,alerts,account);}catch(Exception ignored){}finally{imageQueued.set(false);}});
                return response;
            }
            case "products.notify": InventoryAlerts.showProducts(context,input);return new JSONObject().put("saved",true);
            case "inventory.notify": InventoryAlerts.show(context,input);return new JSONObject().put("saved",true);
            case "workspace.head": return database.workspaceHead(input.getString("key"));
            case "workspace.get": return database.workspaceGet(input.getString("key"));
            case "workspace.put": { Object result=database.workspacePut(input);if("settings".equals(input.optString("key")))LiveSync.applySettings(context,input.getJSONObject("value"));if(input.optString("key").equals("reviews-config:"+session.status().optString("account")))LiveSync.applyReviewSettings(context,input.getJSONObject("value"));return result; }
            case "workspace.chunk": return database.workspaceChunk(input);
            case "workspace.upload": return database.workspaceUpload(input);
            case "source.begin": return database.begin(input);
            case "source.commit": return database.commit(input);
            case "source.count": return database.count(input.getString("account"));
            case "source.list": return database.list(input);
            case "background.pending": return database.pendingBackground(input.getString("account"));
            case "background.read": return database.backgroundRead(input.getString("account"),input.getString("id"),input.getString("url"));
            case "image.get": return images.download(input.getString("url"));
            case "notification.navigate": {
                if (activity instanceof MainActivity) {
                    JSONObject nav = ((MainActivity) activity).getPendingNav();
                    return nav != null ? nav : new JSONObject();
                }
                return new JSONObject();
            }
            case "notification.ack": {
                if (activity instanceof MainActivity) {
                    String eventId = input.optString("eventId");
                    boolean acknowledged = ((MainActivity) activity).acknowledgePendingNav(eventId);
                    return new JSONObject().put("acknowledged", acknowledged);
                }
                return new JSONObject().put("acknowledged", false);
            }
            default: throw new IllegalArgumentException("Unsupported bridge operation.");
        }
    }
    private void respond(JavaScriptReplyProxy reply,JSONObject result) {
        String message=result.toString(); main.post(() -> { if (!closed && (activity==null || !activity.isFinishing())) { try { reply.postMessage(message); } catch (Exception ignored) { /* The old document may have closed. */ } } });
    }
    void backgrounded() { LiveSync.kick(); }
    void documentChanged() {
        // A replaced WebView document cannot keep a renewable JS writer lease alive.
        session.cancel();
        // Unified engine owns its own lease; a UI document must never revoke it.
    }
    void close() { closed=true; session.cancel(); network.shutdownNow(); media.shutdown(); storage.execute(database::close); storage.shutdown(); }
}
