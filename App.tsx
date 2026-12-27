import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from './supabase';

type FeeType = 'monthly' | 'perClass';
type ClassRecord = { id: string; date: string; cancelled: boolean; rate: number; topic?: string };
type Payment = { id: string; date: string; amount: number };
type Student = {
  id: string;
  created: string; // যোগ করার সময়
  name: string;
  feeType: FeeType;
  fee: number;
  classes: ClassRecord[];
  payments: Payment[];
};

const GREEN = '#1F5C4A';

const sameMonth = (iso: string, m: Date) => {
  const d = new Date(iso);
  return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth();
};

// যোগ করার মাস থেকে এই মাস পর্যন্ত কয় মাস
const monthsSince = (created: string) => {
  const a = new Date(created);
  const b = new Date();
  return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
};

const balance = (s: Student) => {
  const billed =
    s.feeType === 'monthly'
      ? s.fee * monthsSince(s.created)
      : s.classes.filter((c) => !c.cancelled).reduce((sum, c) => sum + c.rate, 0);
  return billed - s.payments.reduce((sum, p) => sum + p.amount, 0);
};

const balanceText = (s: Student) => {
  const b = balance(s);
  return b >= 0 ? `Due: ${b} BDT` : `Advance: ${-b} BDT`;
};

export default function App() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [fee, setFee] = useState('');
  const [feeType, setFeeType] = useState<FeeType>('monthly');
  const [amount, setAmount] = useState('');
  const [month, setMonth] = useState(new Date());
  const [day, setDay] = useState(new Date());
  const [topic, setTopic] = useState('');

  // Supabase থেকে সব data আনে
  const load = async () => {
    const { data, error } = await supabase
      .from('students')
      .select('id, name, fee_type, fee, created_at, class_records(*), payments(*)')
      .order('created_at');
    if (error) {
      Alert.alert('Could not load data', error.message);
      return;
    }
    setStudents(data.map((s: any) => ({
      id: s.id,
      name: s.name,
      feeType: s.fee_type,
      fee: s.fee,
      created: s.created_at,
      classes: s.class_records,
      payments: s.payments.sort((a: Payment, b: Payment) => a.date.localeCompare(b.date)),
    })));
    setLoaded(true);
  };

  useEffect(() => { load(); }, []);

  // online-এ বদল করে, তারপর নতুন data আনে
  const saving = useRef(false);
  const run = async (query: PromiseLike<{ error: { message: string } | null }>) => {
    if (saving.current) return false;
    saving.current = true;
    const { error } = await query;
    if (error) Alert.alert('Could not save', error.message);
    else await load();
    saving.current = false;
    return !error;
  };

  const addStudent = async () => {
    const value = Number(fee);
    if (!name.trim() || !(value > 0)) {
      Alert.alert('Enter a name and a fee');
      return;
    }
    const ok = await run(supabase.from('students')
      .insert({ name: name.trim(), fee_type: feeType, fee: value }));
    if (ok) {
      setName('');
      setFee('');
    }
  };

  const open = students.find((s) => s.id === openId);

  if (open) {
    // calendar-এ বাছাই করা তারিখে class যোগ করে
    // calendar-এ বাছাই করা তারিখে class যোগ করে
    const addClass = async (cancelled: boolean) => {
      const now = new Date();
      const date = new Date(day.getFullYear(), day.getMonth(), day.getDate(),
        now.getHours(), now.getMinutes(), now.getSeconds());
      if (date > now) {
        Alert.alert('You cannot mark a future date');
        return;
      }
      const ok = await run(supabase.from('class_records').insert({
        student_id: open.id, date: date.toISOString(), cancelled, rate: open.fee,
        topic: topic.trim(),
      }));
      if (ok) setTopic('');
    };

    const removeClass = (id: string, date: string) =>
      Alert.alert('Delete this class?', new Date(date).toDateString(), [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => run(supabase.from('class_records').delete().eq('id', id)),
        },
      ]);

    const addPayment = async () => {
      const value = Number(amount);
      if (!(value > 0)) {
        Alert.alert('Enter the amount received');
        return;
      }
      const ok = await run(supabase.from('payments').insert({ student_id: open.id, amount: value }));
      if (ok) setAmount('');
    };

    const remove = () =>
      Alert.alert('Delete student?', `All records of ${open.name} will be lost.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => run(supabase.from('students').delete().eq('id', open.id)),
        },
      ]);

    const classes = open.classes
      .filter((c) => sameMonth(c.date, month))
      .sort((a, b) => b.date.localeCompare(a.date));
    const payments = open.payments.filter((p) => sameMonth(p.date, month));
    const move = (step: number) => {
      const next = new Date(month.getFullYear(), month.getMonth() + step, 1);
      setMonth(next);
      setDay(sameMonth(new Date().toISOString(), next) ? new Date() : next);
    };

    // মাসের শুরুর ফাঁকা ঘর + তারিখগুলো
    const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
    const totalDays = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cells = [
      ...Array(firstWeekday).fill(0),
      ...Array.from({ length: totalDays }, (_, i) => i + 1),
    ];
    const monthName = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
      'August', 'September', 'October', 'November', 'December'][month.getMonth()];

    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <Button title="Back" color={GREEN}
          onPress={() => { setOpenId(null); setAmount(''); setTopic(''); }} />
        <Text style={styles.title}>{open.name}</Text>
        <Text style={styles.big}>{balanceText(open)}</Text>

        <View style={styles.row}>
          <Button title="Previous" color={GREEN} onPress={() => move(-1)} />
          <Text style={styles.name}>{monthName} {month.getFullYear()}</Text>
          <Button title="Next" color={GREEN} onPress={() => move(1)} />
        </View>

        <View style={styles.grid}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((w) => (
            <Text key={w} style={[styles.cell, styles.weekday]}>{w}</Text>
          ))}
          {cells.map((n, i) => {
            const found = classes.filter((c) => new Date(c.date).getDate() === n);
            const done = found.some((c) => !c.cancelled);
            const color = done ? GREEN : found.length ? '#A04030' : 'transparent';
            return (
              <Pressable key={i} disabled={!n} style={styles.cell}
                onPress={() => setDay(new Date(month.getFullYear(), month.getMonth(), n))}>
                <View style={[styles.circle, { backgroundColor: color },
                  n === day.getDate() && styles.selected]}>
                  <Text style={{ color: found.length ? '#fff' : '#222' }}>{n || ''}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.name}>Selected: {day.toDateString()}</Text>
        <TextInput style={styles.input} placeholder="What did you teach?" multiline
          value={topic} onChangeText={setTopic} />
        <Button title="Mark Class" color={GREEN} onPress={() => addClass(false)} />
        <Button title="Mark Cancelled" color="#A04030" onPress={() => addClass(true)} />

        <Text style={styles.name}>Class history</Text>
        <Text>
          Completed: {classes.filter((c) => !c.cancelled).length}, Cancelled: {classes.filter((c) => c.cancelled).length}
        </Text>
        {classes.length === 0 && <Text>No classes in this month.</Text>}
        {classes.map((c) => (
          <Pressable key={c.id} style={styles.card} onLongPress={() => removeClass(c.id, c.date)}>
            <Text style={styles.name}>
              {new Date(c.date).toDateString()}{c.cancelled ? ' (cancelled)' : ''}
            </Text>
            <Text>{c.topic || 'No topic written'}</Text>
          </Pressable>
        ))}
        {classes.length > 0 && <Text>Press and hold a class to delete it.</Text>}

        <TextInput style={styles.input} placeholder="Amount received (BDT)" keyboardType="numeric"
          value={amount} onChangeText={setAmount} />
        <Button title="Add Payment" color={GREEN} onPress={addPayment} />

        <Text>Paid in {monthName}: {payments.reduce((sum, p) => sum + p.amount, 0)} BDT</Text>

        <Button title="Undo last payment" color="gray"
          onPress={() => {
            const last = open.payments[open.payments.length - 1];
            if (last) run(supabase.from('payments').delete().eq('id', last.id));
          }} />
        <Button title="Delete student" color="#A04030" onPress={remove} />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>TuitionTrack</Text>

      <TextInput style={styles.input} placeholder="Student name" value={name} onChangeText={setName} />
      <View style={styles.row}>
        <Button title="Monthly" color={feeType === 'monthly' ? GREEN : 'gray'}
          onPress={() => setFeeType('monthly')} />
        <Button title="Per class" color={feeType === 'perClass' ? GREEN : 'gray'}
          onPress={() => setFeeType('perClass')} />
      </View>
      <TextInput style={styles.input} placeholder="Fee (BDT)" keyboardType="numeric"
        value={fee} onChangeText={setFee} />
      <Button title="Add Student" color={GREEN} onPress={addStudent} disabled={!loaded} />

      {loaded && students.length === 0 && <Text>Add your first student above.</Text>}
      {students.map((s) => (
        <Pressable key={s.id} style={styles.card}
          onPress={() => { setMonth(new Date()); setDay(new Date()); setOpenId(s.id); }}>
          <Text style={styles.name}>{s.name}</Text>
          <Text>{balanceText(s)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 20, paddingTop: 60, paddingBottom: 60, gap: 12 },
  title: { fontSize: 28, fontWeight: 'bold', color: GREEN },
  big: { fontSize: 22, fontWeight: 'bold' },
  name: { fontSize: 18, fontWeight: 'bold' },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.28%', alignItems: 'center', paddingVertical: 3 },
  weekday: { textAlign: 'center', fontWeight: 'bold' },
  circle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  selected: { borderWidth: 2, borderColor: '#E0A100' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  card: { borderLeftWidth: 4, borderLeftColor: GREEN, backgroundColor: '#F2F6F4', padding: 14 },
});