import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Alert, Button, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

type FeeType = 'monthly' | 'perClass';
type ClassRecord = { date: string; cancelled: boolean; rate: number; topic?: string };
type Payment = { date: string; amount: number };
type Student = {
  id: string; // যোগ করার সময় (timestamp)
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
const monthsSince = (id: string) => {
  const a = new Date(Number(id));
  const b = new Date();
  return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
};

const balance = (s: Student) => {
  const billed =
    s.feeType === 'monthly'
      ? s.fee * monthsSince(s.id)
      : s.classes.filter((c) => !c.cancelled).reduce((sum, c) => sum + c.rate, 0);
  return billed - s.payments.reduce((sum, p) => sum + p.amount, 0);
};

const balanceText = (s: Student) => {
  const b = balance(s);
  return b >= 0 ? `Due: ${b} BDT` : `Advance: ${-b} BDT`;
};

// আগের version-এর data থাকলে নতুন format-এ আনে
const upgrade = (s: any): Student => ({
  ...s,
  feeType: s.feeType ?? 'monthly',
  fee: s.fee ?? 0,
  payments: s.payments ?? [],
  classes: s.classes.map((c: any) =>
    typeof c === 'string' ? { date: c, cancelled: false, rate: 0 } : c
  ),
});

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

  useEffect(() => {
    AsyncStorage.getItem('students')
      .then((data) => {
        if (data) setStudents(JSON.parse(data).map(upgrade));
        setLoaded(true);
      })
      .catch(() => Alert.alert('Could not load data', 'Close the app and open it again.'));
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem('students', JSON.stringify(students)).catch(console.error);
  }, [students, loaded]);

  const update = (id: string, change: (s: Student) => Student) =>
    setStudents((list) => list.map((s) => (s.id === id ? change(s) : s)));

  const addStudent = () => {
    const value = Number(fee);
    if (!name.trim() || !(value > 0)) {
      Alert.alert('Enter a name and a fee');
      return;
    }
    setStudents((list) => [
      ...list,
      { id: String(Date.now()), name: name.trim(), feeType, fee: value, classes: [], payments: [] },
    ]);
    setName('');
    setFee('');
  };

  const open = students.find((s) => s.id === openId);

  if (open) {
    // calendar-এ বাছাই করা তারিখে class যোগ করে
    const addClass = (cancelled: boolean) => {
      const now = new Date();
      const date = new Date(day.getFullYear(), day.getMonth(), day.getDate(),
        now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
      if (date > now) {
        Alert.alert('You cannot mark a future date');
        return;
      }
      update(open.id, (s) => ({
        ...s,
        classes: [...s.classes,
          { date: date.toISOString(), cancelled, rate: s.fee, topic: topic.trim() }],
      }));
      setTopic('');
    };

    const removeClass = (date: string) =>
      Alert.alert('Delete this class?', new Date(date).toDateString(), [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => update(open.id, (s) => ({
            ...s, classes: s.classes.filter((c) => c.date !== date),
          })),
        },
      ]);

    const addPayment = () => {
      const value = Number(amount);
      if (!(value > 0)) {
        Alert.alert('Enter the amount received');
        return;
      }
      update(open.id, (s) => ({
        ...s,
        payments: [...s.payments, { date: new Date().toISOString(), amount: value }],
      }));
      setAmount('');
    };

    const remove = () =>
      Alert.alert('Delete student?', `All records of ${open.name} will be lost.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => setStudents((list) => list.filter((s) => s.id !== open.id)),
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
          <Pressable key={c.date} style={styles.card} onLongPress={() => removeClass(c.date)}>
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
          onPress={() => update(open.id, (s) => ({ ...s, payments: s.payments.slice(0, -1) }))} />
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