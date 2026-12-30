/* The form of the Forms guide, "With a form library" (apps/docs/src/pages/guides.tsx), as an app would write it: only
   the package's name is changed for its source. form-library.test.tsx compares the two, so change both together. */
import { Controller, useForm } from 'react-hook-form';
import { Button, Checkbox, NumberField, Select, Switch, TextField } from '../src';

type Order = { email: string; size: string | null; count: number | null; gift: boolean; terms: boolean };
const SIZES = [{ value: 's', label: 'Small' }, { value: 'l', label: 'Large' }];

export function OrderForm({ onOrder }: { onOrder: (order: Order) => void }) {
  const { register, control, handleSubmit, formState: { errors } } = useForm<Order>({
    defaultValues: { email: '', size: null, count: null, gift: false, terms: false },
  });
  return (
    <form onSubmit={handleSubmit(onOrder)}>
      <TextField label="Email" error={errors.email?.message}
        {...register('email', { required: 'Enter an email address' })} />
      <Controller name="size" control={control} rules={{ required: 'Choose a size' }}
        render={({ field, fieldState }) => (
          <Select label="Size" options={SIZES} error={fieldState.error?.message} {...field} />
        )} />
      <Controller name="count" control={control} rules={{ required: 'Enter a quantity' }}
        render={({ field, fieldState }) => (
          <NumberField label="Quantity" min={1} error={fieldState.error?.message} {...field} />
        )} />
      <Controller name="gift" control={control}
        render={({ field: { value, ...field } }) => (
          <Switch label="It is a gift" description="Leaves the price off the packing slip" checked={value} {...field} />
        )} />
      <Controller name="terms" control={control} rules={{ required: 'Accept the terms to order' }}
        render={({ field: { value, ...field }, fieldState }) => (
          <Checkbox label="I accept the terms" checked={value} error={fieldState.error?.message} {...field} />
        )} />
      <Button type="submit" variant="filled">Order</Button>
    </form>
  );
}
