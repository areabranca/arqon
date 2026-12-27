# frozen_string_literal: true

module Areabranca
  module Arqon
    module Exporter
      extend self

      CLASSIFIED = 'Areabranca.Arqon.Classification.v1'
      KINDS = %w[room wall door window slab column beam deck].freeze
      FIELDS = %w[kind id floor elevation floorHeight host].freeze

      def native?(entity)
        entity.is_a?(Sketchup::Group) || entity.is_a?(Sketchup::ComponentInstance)
      end

      def selected(model)
        raise 'Exit group or component edit mode first.' if model.active_path
        raise 'Select exactly one group or component.' unless model.selection.length == 1

        entity = model.selection.first
        raise 'Select a group or component.' unless native?(entity)

        entity
      end

      # Check every transformed face. A bounding box alone could turn a cut wall into a solid.
      def bounds(entity, kind)
        room = kind == 'room'
        children = entity.definition.entities.to_a
        faces = children.grep(Sketchup::Face)
        edges = children.grep(Sketchup::Edge)
        unless faces.size == (room ? 1 : 6) && edges.size == (room ? 4 : 12) &&
               faces.size + edges.size == children.size &&
               edges.all? { |e| e.faces.size == (room ? 1 : 2) }
          raise(room ? 'Room requires a single grouped rectangular floor face.' :
            'Use a closed six-face box with no cut-outs, loose edges or nested objects.')
        end
        polygons = faces.map do |face|
          raise 'Use four-corner faces without holes.' unless face.loops.size == 1 && face.outer_loop.vertices.size == 4

          face.outer_loop.vertices.map do |vertex|
            world = vertex.position.transform(entity.transformation)
            world.to_a.map { |v| (v.to_f * 25.4).round(5) }
          end
        end
        points = polygons.flatten(1).uniq
        axes = points.transpose.map { |axis| axis.uniq.sort }
        unless axes.map(&:length) == [2, 2, room ? 1 : 2] && points.size == (room ? 4 : 8) &&
               polygons.all? { |p| p.transpose.count { |a| a.uniq.one? } == 1 }
          raise 'Geometry must be rectangular and aligned to the world axes.'
        end
        [axes.map(&:first), axes.map(&:last)]
      end

      def properties(entity)
        FIELDS.to_h { |key| [key, entity.get_attribute(CLASSIFIED, key, nil)] }
      end

      def classify
        model = Sketchup.active_model
        entity = selected(model)
        raise 'Imported snapshot. Use a separate native group for classification.' if entity.attribute_dictionary(DICTIONARY)
        raise 'The selection is locked.' if entity.locked?

        old = properties(entity)
        defaults = [old['kind'] || 'wall', old['id'] || "Element#{entity.persistent_id}",
                    old['floor'] || 'Ground', (old['elevation'] || 0).to_s, (old['floorHeight'] || 3000).to_s,
                    old['host'] || '']
        values = UI.inputbox(['Element type', 'Element ID', 'Storey ID', 'Storey elevation (mm)',
                              'Storey height (mm)', 'Wall ID (door/window only)'], defaults,
                             [KINDS.join('|'), '', '', '', '', ''], 'Arqon · Classify selection')
        return unless values

        kind, id, floor, elevation, height, host = values.map { |s| s.to_s.strip }
        host = '' unless %w[door window].include?(kind)
        ids = [id, floor]
        ids << host if %w[door window].include?(kind)
        raise 'Use IDs starting with a letter, followed by letters, digits or underscores.' unless ids.all? { |s| /\A[A-Za-z][A-Za-z0-9_]{0,79}\z/.match?(s) }
        raise 'Use whole millimetres and a positive height.' unless /\A-?\d+\z/.match?(elevation) && /\A\d+\z/.match?(height) && height.to_i.positive?

        bounds(entity, kind)
        edit(model, 'Classify Arqon element') do
          FIELDS.zip([kind, id, floor, elevation.to_i, height.to_i, host]).each do |key, value|
            entity.set_attribute(CLASSIFIED, key, value)
          end
        end
      rescue StandardError => e
        UI.messagebox("Arqon · #{e.message}")
      end

      def edit(model, name)
        raise 'Unable to start operation.' unless model.start_operation(name, true)
        begin
          yield
          raise 'Could not commit changes.' unless model.commit_operation
        rescue StandardError
          model.abort_operation
          raise
        end
      end

      def demo
        model = Sketchup.active_model
        raise 'Exit edit mode and use an empty model for this example.' if model.active_path || model.entities.length.positive?
        return unless UI.messagebox('Create eight classified sample groups in this empty model?', MB_YESNO) == IDYES

        sample = JSON.parse(File.read(File.join(__dir__, 'demo.json')))
        edit(model, 'Create Arqon export example') do
          sample.fetch('elements').each do |row|
            group = model.entities.add_group
            group.name = row.fetch('id')
            x, y, z = row.fetch('min').map { |n| n / 25.4 }
            u, v, top = row.fetch('max').map { |n| n / 25.4 }
            face = group.entities.add_face([x, y, z], [u, y, z], [u, v, z], [x, v, z])
            raise 'Unable to create the example footprint.' unless face

            face.reverse! if face.normal.z.negative?
            face.pushpull(top - z) if top > z
            bounds(group, row['kind'])
            FIELDS.each { |field| group.set_attribute(CLASSIFIED, field, row.fetch(field, '')) }
          end
        end
        model.active_view.zoom_extents
      rescue StandardError => e
        UI.messagebox("Arqon · #{e.message}")
      end

      def clear
        model = Sketchup.active_model
        entity = selected(model)
        raise 'Select an unlocked classified element.' if entity.locked? || !entity.attribute_dictionary(CLASSIFIED)

        edit(model, 'Remove Arqon classification') { entity.delete_attribute(CLASSIFIED) }
      rescue StandardError => e
        UI.messagebox("Arqon · #{e.message}")
      end

      def snapshot(model, name)
        raise 'Exit group or component edit mode first.' if model.active_path

        ignored = 0
        rows = []
        model.entities.each do |entity|
          unless native?(entity) && entity.attribute_dictionary(CLASSIFIED)
            ignored += 1
            next
          end
          attrs = properties(entity)
          begin
            low, high = bounds(entity, attrs['kind'])
          rescue StandardError => e
            raise "#{attrs['floor']}.#{attrs['id']} · #{e.message}"
          end
          rows << attrs.merge('externalId' => entity.persistent_id.to_s, 'min' => low, 'max' => high)
        end
        raise 'Classify at least one top-level group or component first.' if rows.empty?
        raise 'Maximum 4096 elements.' if rows.length > 4096

        JSON.generate(version: 1, application: 'SketchUp', building: name, unit: 'mm',
                      elements: rows.sort_by { |e| e['externalId'] }, ignored: ignored)
      end

      def save(name, bytes)
        path = UI.savepanel('Save a new Arqon file', nil, "#{name}.arq")
        return false unless path

        path += '.arq' unless path.downcase.end_with?('.arq')
        yield if block_given?
        File.open(path, 'wbx') { |file| file.write(bytes) }
        true
      rescue Errno::EEXIST
        raise 'File already exists. Choose a new name to preserve the original.'
      end

      def recover
        entity = selected(Sketchup.active_model)
        encoded = entity.get_attribute('Areabranca.Arqon.Original', 'source')
        raise 'Select a building imported with Keep original source enabled.' unless encoded

        bytes = Base64.strict_decode64(encoded)
        raise 'Source revision mismatch.' unless Digest::SHA256.hexdigest(bytes) == entity.get_attribute(DICTIONARY, 'source_sha256')

        save('Original', bytes)
      rescue StandardError => e
        UI.messagebox("Arqon · #{e.message}")
      end

      def review
        return @dialog.bring_to_front if @dialog&.visible?

        model = Sketchup.active_model
        input = UI.inputbox(['Building ID'], ['Project'], 'Export classified Arqon elements')
        return unless input

        name = input.first.strip
        raise 'Enter a building ID using ASCII letters, digits and underscores.' unless /\A[A-Za-z][A-Za-z0-9_]{0,79}\z/.match?(name)
        json = snapshot(model, name)
        dialog = UI::HtmlDialog.new(dialog_title: 'Arqon · Export', width: 580, height: 760,
                                    resizable: true, style: UI::HtmlDialog::STYLE_DIALOG)
        @dialog = dialog
        dialog.set_file(File.join(__dir__, 'review.html'))
        dialog.add_action_callback('ready') do |_context|
          dialog.execute_script("prepareExport('#{Base64.strict_encode64(json)}')")
        end
        dialog.add_action_callback('save') do |_context, source|
          begin
            raise 'Invalid candidate.' unless source.is_a?(String) && source.bytesize <= 262_144 && source.start_with?("// @arqon 1\n")

            saved = save(name, source) do
              unless model == Sketchup.active_model && snapshot(model, name) == json
                raise 'Model changed. Close this review and export again.'
              end
            end
            dialog.close if saved
          rescue StandardError => e
            UI.messagebox("Arqon · #{e.message}")
          end
        end
        dialog.set_on_closed { @dialog = nil if @dialog == dialog }
        dialog.show
      rescue StandardError => e
        UI.messagebox("Arqon · #{e.message}")
      end
    end
  end
end
