package app.servicetracker;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Iterator;
import java.util.Locale;
import org.json.JSONObject;

/** Shows the nightly notification, and sets the alarm again after a restart or an update. */
public class ReminderReceiver extends BroadcastReceiver {
    static final String CHANNEL = "nightly";

    @Override
    public void onReceive(Context c, Intent intent) {
        if (Reminder.FIRE.equals(intent.getAction()) && Reminder.on(c) && !loggedToday(c)) show(c);
        Reminder.schedule(c);
    }

    private static boolean loggedToday(Context c) {
        try {
            String json = Store.load(c);
            if (json == null) return false;
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            JSONObject all = new JSONObject(json);
            for (Iterator<String> ids = all.keys(); ids.hasNext(); ) {
                if (today.equals(all.getJSONObject(ids.next()).optString("date"))) return true;
            }
        } catch (Exception e) {
            return false; // When unsure, remind.
        }
        return false;
    }

    static void createChannel(Context c) {
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Nightly reminder", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Asks for tonight's tips if you haven't added them");
        c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
    }

    private static void show(Context c) {
        createChannel(c);
        PendingIntent open = PendingIntent.getActivity(c, 2,
                new Intent(c, MainActivity.class).setAction(Reminder.FIRE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        c.getSystemService(NotificationManager.class).notify(1, new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_note)
                .setColor(c.getColor(R.color.wine))
                .setContentTitle("How were tips tonight?")
                .setContentText("Add your tips and whether it was busy or slow.")
                .setContentIntent(open)
                .setAutoCancel(true)
                .build());
    }
}
